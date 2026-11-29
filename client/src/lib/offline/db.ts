import Dexie, { type EntityTable } from "dexie";
import type { Product } from "@/features/pos/seed";

export type Business = {
  id: string;
  name: string;
  subtitle: string;
  footer: string;
  currency: string;
  logo: string;
  deviceLimit: number;
  createdAt: string;
  phone?: string;
  ticketCopies?: 1 | 2;
  cloudPending?: boolean;
};
export type LocalProduct = Product & {
  businessId: string;
  active: boolean;
  cloudPending?: boolean;
};
export type Sale = {
  id: string;
  businessId: string;
  folio: string;
  createdAt: string;
  items: unknown[];
  total: number;
  shippingFee?: number;
  deliveryAddress?: string;
  paymentMethod: string;
  received: number;
  change: number;
  cashierId: string;
  cashierName: string;
  deviceId: string;
  syncStatus: "pending" | "synced" | "failed";
  syncedAt?: string;
  updatedAt?: string;
  voidedAt?: string | null;
  voidedBy?: string | null;
  voidReason?: string | null;
};

class AntojitosDatabase extends Dexie {
  businesses!: EntityTable<Business, "id">;
  products!: EntityTable<LocalProduct, "id">;
  sales!: EntityTable<Sale, "id">;
  constructor() {
    super("antojitos-pos-v1");
    this.version(1).stores({
      businesses: "id, name, createdAt",
      products: "id, businessId, category, active, name",
      sales:
        "id, businessId, createdAt, folio, cashierId, deviceId, syncStatus",
    });
    this.version(2)
      .stores({
        businesses: "id, name, createdAt",
        products: "id, businessId, category, active, name",
        sales:
          "id, businessId, createdAt, folio, cashierId, deviceId, syncStatus",
      })
      .upgrade(async tx => {
        await tx
          .table("businesses")
          .toCollection()
          .modify((business: Business) => {
            business.phone ??= "";
            business.ticketCopies ??= 2;
          });
        await tx
          .table("sales")
          .toCollection()
          .modify((sale: Sale) => {
            sale.shippingFee ??= 0;
          });
      });
  }
}
export const db = new AntojitosDatabase();
