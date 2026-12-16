import { describe, expect, it } from "vitest";
import { MOCK_DODO_PRODUCT_IDS, createMockDodo } from "./dodoMock";

describe("the mock Dodo across server starts", () => {
  // The local D1 keeps last run's payments; a restarted count once handed out pay_mock_2 again (2026-12-17 gate).
  it("two mocks never hand out the same payment, refund or dispute id", async () => {
    const ids: string[] = [];
    for (const mock of [createMockDodo(), createMockDodo()]) {
      const { session_id } = await mock.createCheckout({
        productId: MOCK_DODO_PRODUCT_IDS.tarot!,
        orderId: "order_one",
        returnUrl: "http://localhost:3100/en/pay/success",
        cancelUrl: "http://localhost:3100/en/pricing",
      });
      const paymentId = mock.pay(session_id);
      const refund = await mock.createRefund({ paymentId, reason: "test", idempotencyKey: "k1" });
      ids.push(paymentId, refund.refund_id, mock.dispute(paymentId, "opened"));
    }
    expect(new Set(ids).size).toBe(6);
    expect(ids[0]).toMatch(/^pay_mock_[0-9a-f]{8}_\d+$/);
  });
});
