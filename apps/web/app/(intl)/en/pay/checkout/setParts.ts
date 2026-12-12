/**
 * The two readings of the 2027 set, in the catalog's order (lib/pay/catalog.ts `includes`, which no English page may import;
 * EnCheckoutView.test.tsx holds the two equal). A file of its own: the server page reads it, and a value exported from a
 * "use client" file reaches a server component only as a client reference.
 */
export const SET_PARTS = ["newyear-2027", "match"] as const;
