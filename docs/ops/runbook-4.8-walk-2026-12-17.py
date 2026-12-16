import sqlite3, glob, sys, time
db = sqlite3.connect(":memory:")
for f in sorted(glob.glob("migrations/*.sql")): db.executescript(open(f, encoding="utf-8").read())
ms = 1797400000000
def run(label, sql):
    print(f"\n-- {label}\n{sql}")
    for st in [x.strip() for x in sql.split(";") if x.strip()]:
        cur = db.execute(st)
        if st.upper().startswith("SELECT"):
            rows = cur.fetchall(); print("   rows:", rows)
        else:
            print("   changes:", cur.rowcount)
    db.commit()
seed = f"""
INSERT INTO users (id, customer_key, created_at, last_login_at) VALUES ('u1','ck1',{ms},{ms});
INSERT INTO orders (id,user_id,product_id,amount_krw,order_name,status,return_to,withdrawal_ack_at,cancel_attempt,created_at,updated_at,currency_code,provider,market,locale) VALUES
 ('o_paid','u1','tarot',5900,'Tarot','paid','/en',{ms},0,{ms},{ms},'USD','dodo','intl','en'),
 ('o_ref','u1','saju',14900,'Saju','refunding','/en',{ms},0,{ms},{ms},'USD','dodo','intl','en'),
 ('o_set1','u1','set-2027',29900,'Set','paid','/en',{ms},0,{ms},{ms},'USD','dodo','intl','en'),
 ('o_set2','u1','set-2027',29900,'Set','paid','/en',{ms},0,{ms},{ms},'USD','dodo','intl','en');
INSERT INTO payments (payment_key,order_id,total_amount,status,canceled_amount,mode,updated_at,currency_code) VALUES
 ('pay_a','o_paid',399,'DONE',0,'dodo_test',{ms},'USD'),
 ('pay_b','o_ref',999,'DONE',0,'dodo_test',{ms},'USD'),
 ('pay_c','o_set1',1999,'DONE',0,'dodo_test',{ms},'USD'),
 ('pay_d','o_set2',1999,'DONE',0,'dodo_test',{ms},'USD');
INSERT INTO credit_lots (id,user_id,currency,source,order_id,product_id,units_total,units_left,status,created_at) VALUES
 ('l_a','u1','paid','order','o_paid','tarot',1,1,'active',{ms}),
 ('l_b','u1','paid','order','o_ref','saju',1,1,'refunding',{ms}),
 ('l_c1','u1','paid','order','o_set1','newyear-2027',1,1,'active',{ms}),
 ('l_c2','u1','paid','order','o_set1','match',1,1,'active',{ms}),
 ('l_d1','u1','paid','order','o_set2','newyear-2027',1,0,'active',{ms}),
 ('l_d2','u1','paid','order','o_set2','match',1,1,'active',{ms});
INSERT INTO provider_refunds (id,refund_ref,provider,order_id,payment_ref,amount,currency_code,basis,status,origin,needs_review,created_at,updated_at) VALUES
 ('r_send',NULL,'dodo','o_ref','pay_b',999,'USD','order','pending','ours',0,{ms},{ms}),
 ('r_p1','ref_1','dodo','o_set1','pay_c',1000,'USD','order','succeeded','provider',1,{ms},{ms}),
 ('r_p2','ref_2','dodo','o_set2','pay_d',1000,'USD','order','succeeded','provider',1,{ms},{ms});
INSERT INTO disputes (id,provider,order_id,payment_ref,amount,currency_code,status,opened_at) VALUES ('d1','dodo','o_paid','pay_a',399,'USD','opened',{ms});
"""
try:
    db.executescript(seed)
except Exception as e:
    print("SEED ERR", e); sys.exit(1)
print("seeded: 4 orders, 4 payments (dodo_test), 6 lots, 3 provider_refunds (1 pending, 2 dashboard partials), 1 open dispute")
run("13.1 step 1: test orders to refund", "SELECT o.id FROM orders o JOIN payments p ON p.order_id = o.id WHERE p.mode = 'dodo_test' AND o.status = 'paid'")
run("13.1 step 2a (must be empty before the swap)", "SELECT id, fail_code FROM orders WHERE provider = 'dodo' AND status = 'refunding'")
run("13.1 step 2b", "SELECT id, order_id, status, basis FROM provider_refunds WHERE status IN ('sending', 'pending', 'review') OR needs_review = 1 OR (status = 'failed' AND basis = 'payment')")
run("13.1 step 2c", "SELECT id, order_id, status FROM disputes WHERE status IN ('opened', 'challenged', 'expired')")
run("13.2 partial refund made in the dashboard: find", "SELECT r.id, r.order_id, r.refund_ref, r.amount, r.status, o.status AS order_status FROM provider_refunds r JOIN orders o ON o.id = r.order_id WHERE r.needs_review = 1 AND r.origin = 'provider'")
run("13.2 outcome 1, keep the reading (r_p1)", f"UPDATE provider_refunds SET needs_review = 0, updated_at = {ms} WHERE id = 'r_p1' AND needs_review = 1")
run("13.2 outcome 2, take it back: look (o_set2)", "SELECT id, product_id, status, units_left, units_total FROM credit_lots WHERE order_id = 'o_set2'")
run("13.2 outcome 2, take it back: the four (lot l_d2, row r_p2)", f"UPDATE credit_lots SET units_left = 0, status = 'refunding' WHERE id = 'l_d2' AND order_id = 'o_set2' AND status = 'active' AND units_left = units_total; INSERT INTO ledger (user_id, currency, kind, units, lot_id, order_id, idem_key, created_at) SELECT user_id, currency, 'refund', units_total, id, order_id, 'refund:' || id, {ms} FROM credit_lots WHERE id = 'l_d2' AND status = 'refunding'; UPDATE credit_lots SET status = 'refunded' WHERE id = 'l_d2' AND status = 'refunding'; UPDATE provider_refunds SET needs_review = 0, updated_at = {ms} WHERE id = 'r_p2' AND needs_review = 1 AND EXISTS (SELECT 1 FROM credit_lots WHERE id = 'l_d2' AND status = 'refunded')")
run("13.2 outcome 2 again (must change nothing: 0,0,0,0)", f"UPDATE credit_lots SET units_left = 0, status = 'refunding' WHERE id = 'l_d2' AND order_id = 'o_set2' AND status = 'active' AND units_left = units_total; INSERT INTO ledger (user_id, currency, kind, units, lot_id, order_id, idem_key, created_at) SELECT user_id, currency, 'refund', units_total, id, order_id, 'refund:' || id, {ms} FROM credit_lots WHERE id = 'l_d2' AND status = 'refunding'; UPDATE credit_lots SET status = 'refunded' WHERE id = 'l_d2' AND status = 'refunding'; UPDATE provider_refunds SET needs_review = 0, updated_at = {ms} WHERE id = 'r_p2' AND needs_review = 1 AND EXISTS (SELECT 1 FROM credit_lots WHERE id = 'l_d2' AND status = 'refunded')")
run("after: lots and ledger", "SELECT id, status, units_left FROM credit_lots WHERE order_id IN ('o_set1','o_set2'); SELECT kind, units, lot_id, idem_key FROM ledger")
run("13.1 step 3: revoke test purchases still active", "UPDATE credit_lots SET status = 'revoked' WHERE status = 'active' AND currency = 'paid' AND order_id IN (SELECT order_id FROM payments WHERE mode = 'dodo_test')")
run("after step 3", "SELECT id, status FROM credit_lots ORDER BY id")
run("13.1 step 2b after the partials were settled", "SELECT id, order_id, status, basis FROM provider_refunds WHERE status IN ('sending', 'pending', 'review') OR needs_review = 1 OR (status = 'failed' AND basis = 'payment')")
