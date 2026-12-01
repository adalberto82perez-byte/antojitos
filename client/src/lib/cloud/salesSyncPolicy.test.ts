import { describe, expect, it } from "vitest";
import { shouldBlockCrossUserSaleInsert } from "./salesSyncPolicy";

describe("cross-user sale synchronization", () => {
  it("allows an authorized member to update a sale already stored in the cloud", () => {
    expect(
      shouldBlockCrossUserSaleInsert("cashier-a", "manager-b", true)
    ).toBe(false);
  });

  it("still blocks inserting a new sale under another user's cashier identity", () => {
    expect(
      shouldBlockCrossUserSaleInsert("cashier-a", "manager-b", false)
    ).toBe(true);
  });

  it("allows the original cashier to insert their own new sale", () => {
    expect(
      shouldBlockCrossUserSaleInsert("cashier-a", "cashier-a", false)
    ).toBe(false);
  });

  it("allows inserts without a cashier ID to use the authenticated user as fallback", () => {
    expect(shouldBlockCrossUserSaleInsert(null, "manager-b", false)).toBe(false);
  });
});
