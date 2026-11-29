import Dexie, { type EntityTable } from "dexie";
import type { Product } from "@/features/pos/seed";

export type Business = { id: string; name: string; subtitle: string; footer: string; currency: string; logo: string; deviceLimit: number; createdAt: string; cloudPending?: boolean };
export type LocalProduct = Product & { businessId: string; active: boolean; cloudPending?: boolean };
export type Sale = { id: string; businessId: string; folio: string; createdAt: string; items: unknown[]; total: number; paymentMethod: string; received: number; change: number; cashierId: string; cashierName: string; deviceId: string; syncStatus: "pending" | "synced" | "failed"; syncedAt?: string };

class AntojitosDatabase extends Dexie {
  businesses!: EntityTable<Business, "id">;
  products!: EntityTable<LocalProduct, "id">;
  sales!: EntityTable<Sale, "id">;
  constructor() {
    super("antojitos-pos-v1");
    this.version(1).stores({
      businesses: "id, name, createdAt",
      products: "id, businessId, category, active, name",
      sales: "id, businessId, createdAt, folio, cashierId, deviceId, syncStatus",
    });
  }
}
export const db = new AntojitosDatabase();
