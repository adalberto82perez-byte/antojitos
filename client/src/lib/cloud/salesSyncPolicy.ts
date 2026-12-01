/**
 * A business member may change an existing sale without becoming its cashier.
 * New sales still have to be inserted by their recorded cashier because the
 * sales_insert_authorized_device policy enforces cashier_user_id = auth.uid().
 */
export function shouldBlockCrossUserSaleInsert(
  cashierId: string | null | undefined,
  currentUserId: string,
  saleExistsInCloud: boolean
): boolean {
  return (
    !saleExistsInCloud && Boolean(cashierId) && cashierId !== currentUserId
  );
}
