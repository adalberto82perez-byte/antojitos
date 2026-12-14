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
  operatingDayStart?: string;
  operatingDayEnd?: string;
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
  deliveryType: "pickup" | "delivery";
  customerName: string;
  customerPhone?: string;
  paymentStatus: "paid" | "pay_on_delivery";
  paidAt: string | null;
  paymentMethod: string;
  received: number;
  change: number;
  cashierId: string;
  cashierName: string;
  deviceId: string;
  syncStatus: "pending" | "synced" | "failed" | "conflict";
  syncedAt?: string;
  updatedAt?: string;
  syncBaseUpdatedAt?: string;
  voidedAt?: string | null;
  voidedBy?: string | null;
  voidReason?: string | null;
  syncError?: string;
};

export type ActiveOrderDraft = {
  id: string;
  cart: unknown[];
  pay: string;
  paymentStatus: "paid" | "pay_on_delivery";
  received: number;
  deliveryType: "pickup" | "delivery";
  shippingFee: number;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  updatedAt: string;
};

class AntojitosDatabase extends Dexie {
  businesses!: EntityTable<Business, "id">;
  products!: EntityTable<LocalProduct, "id">;
  sales!: EntityTable<Sale, "id">;
  activeOrderDrafts!: EntityTable<ActiveOrderDraft, "id">;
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
    this.version(3)
      .stores({
        businesses: "id, name, createdAt",
        products: "id, businessId, category, active, name",
        sales:
          "id, businessId, createdAt, folio, cashierId, deviceId, syncStatus",
      })
      .upgrade(async tx => {
        await tx
          .table("sales")
          .toCollection()
          .modify((sale: Sale) => {
            sale.deliveryType ??=
              (sale.shippingFee ?? 0) > 0 || Boolean(sale.deliveryAddress?.trim())
                ? "delivery"
                : "pickup";
            sale.customerName ??= "";
            sale.paymentStatus ??= "paid";
            sale.paidAt ??= sale.paymentStatus === "paid" ? sale.createdAt : null;
            sale.syncError ??= undefined;
          });
      });
    this.version(4)
      .stores({
        businesses: "id, name, createdAt",
        products: "id, businessId, category, active, name",
        sales:
          "id, businessId, createdAt, folio, cashierId, deviceId, syncStatus",
      })
      .upgrade(async tx => {
        await tx
          .table("sales")
          .toCollection()
          .modify((sale: Sale) => {
            sale.syncBaseUpdatedAt ??=
              sale.syncStatus === "synced" ? sale.updatedAt : undefined;
            sale.deliveryType ??=
              (sale.shippingFee ?? 0) > 0 || Boolean(sale.deliveryAddress?.trim())
                ? "delivery"
                : "pickup";
            sale.customerName ??= "";
            sale.paymentStatus ??= "paid";
            sale.paidAt ??=
              sale.paymentStatus === "paid" ? sale.createdAt : null;
          });
      });
    this.version(5)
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
            business.operatingDayStart ??= "17:00";
            business.operatingDayEnd ??= "02:00";
          });
      });
    this.version(6).stores({
      businesses: "id, name, createdAt",
      products: "id, businessId, category, active, name",
      sales:
        "id, businessId, createdAt, folio, cashierId, deviceId, syncStatus",
      activeOrderDrafts: "id, updatedAt",
    });
  }
}
export const db = new AntojitosDatabase();
