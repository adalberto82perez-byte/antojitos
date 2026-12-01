import {
  createClient,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import {
  db,
  type Business,
  type LocalProduct,
  type Sale,
} from "@/lib/offline/db";
import type { Product } from "@/features/pos/seed";
import { makeId } from "@/lib/offline/utils";
import { shouldBlockCrossUserSaleInsert } from "./salesSyncPolicy";

export type BusinessAccess = {
  businessId: string;
  role: "owner" | "manager" | "cashier";
  displayName: string;
};

export type CachedCloudIdentity = {
  userId: string;
  email: string;
  displayName: string;
  access: BusinessAccess[];
  isPlatformAdmin?: boolean;
  cloudSalesDiagnostics?: {
    received: number;
    stored: number;
    businessIds: string[];
    fetchedAt: string;
  };
  savedAt: string;
};

const CACHE_KEY = "antojitos-cloud-identity-v1";
let client: SupabaseClient | null | undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  const config = window.__MANUS_CONFIG__;
  const url = config?.supabaseUrl?.trim();
  const key = config?.supabasePublishableKey?.trim();
  client =
    url && key
      ? createClient(url, key, {
          global: {
            fetch: (input, init) => {
              const headers = new Headers(init?.headers);
              const fingerprint = localStorage.getItem("antojitos-device-id");
              if (fingerprint)
                headers.set("x-device-fingerprint", fingerprint);
              return fetch(input, { ...init, headers });
            },
          },
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        })
      : null;
  return client;
}

export class DeviceAuthorizationError extends Error {
  constructor() {
    super(
      "Este dispositivo no está autorizado para usar este negocio. Inicia sesión aquí y activa este equipo con un QR emitido por el administrador."
    );
    this.name = "DeviceAuthorizationError";
  }
}

export function getOrCreateDeviceFingerprint(): string {
  let deviceId = localStorage.getItem("antojitos-device-id");
  if (!deviceId || deviceId.startsWith("local-")) {
    deviceId = makeId();
    if (deviceId.startsWith("local-"))
      throw new Error(
        "Este navegador no ofrece un generador criptográfico seguro para autorizar el equipo."
      );
    localStorage.setItem("antojitos-device-id", deviceId);
  }
  return deviceId;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseClient() !== null;
}

export function readCachedIdentity(
  userId?: string
): CachedCloudIdentity | null {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(CACHE_KEY) || "null"
    ) as CachedCloudIdentity | null;
    if (
      !parsed ||
      (userId && parsed.userId !== userId) ||
      !parsed.access?.length
    )
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedIdentity(identity: CachedCloudIdentity): void {
  localStorage.setItem(CACHE_KEY, JSON.stringify(identity));
}

export function clearCachedIdentity(): void {
  localStorage.removeItem(CACHE_KEY);
}

export async function signIn(
  email: string,
  password: string
): Promise<{ user: User; session: Session }> {
  const supabase = getSupabaseClient();
  if (!supabase)
    throw new Error("La conexión de Supabase no está configurada.");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  if (!data.user || !data.session)
    throw new Error("No se pudo iniciar la sesión.");
  return { user: data.user, session: data.session };
}

export async function signOut(): Promise<void> {
  const supabase = getSupabaseClient();
  clearCachedIdentity();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    const { data: sessionData } = await supabase.auth.getSession();
    return sessionData.session?.user ?? null;
  }
  return data.user;
}

function fromBusiness(row: any): Business {
  return {
    id: String(row.id),
    name: row.name,
    subtitle: row.subtitle ?? "",
    footer: row.ticket_footer ?? "",
    currency: row.currency ?? "MXN",
    logo: row.logo ?? "🏪",
    deviceLimit: Number(row.device_limit ?? 1),
    createdAt: row.created_at,
    phone: row.phone ?? "",
    ticketCopies: Number(row.ticket_copies) === 1 ? 1 : 2,
    operatingDayStart: String(row.operating_day_start ?? "17:00").slice(0, 5),
    operatingDayEnd: String(row.operating_day_end ?? "02:00").slice(0, 5),
  };
}

function fromProduct(row: any): LocalProduct {
  const product: Product = {
    id: String(row.id),
    name: row.name,
    category: row.category,
    price: Number(row.price),
    icon: row.icon ?? "🍽️",
    image: row.image_url ?? undefined,
    desc: row.description ?? "",
    variants: row.variants ?? [],
    ingredients: row.ingredients ?? [],
    extras: row.extras ?? [],
  };
  return {
    ...product,
    businessId: row.business_id,
    active: Boolean(row.active),
  };
}

function saleFromRemote(row: any): Sale {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    folio: row.folio,
    createdAt: row.sold_at,
    items: row.items ?? [],
    total: Number(row.total),
    paymentMethod: row.payment_method,
    received: Number(row.cash_received ?? 0),
    change: Number(row.change_given ?? 0),
    shippingFee: Number(row.shipping_fee ?? 0),
    deliveryType:
      row.delivery_type ??
      ((Number(row.shipping_fee) || 0) > 0 || Boolean(row.delivery_address)
        ? "delivery"
        : "pickup"),
    customerName: row.customer_name ?? "",
    customerPhone: row.customer_phone ?? "",
    deliveryAddress: row.delivery_address ?? "",
    paymentStatus: row.payment_status ?? "paid",
    paidAt: row.paid_at ?? row.sold_at,
    cashierId: row.cashier_user_id ?? "",
    cashierName: row.cashier_name ?? "",
    deviceId: row.device_id,
    syncStatus: "synced",
    updatedAt: row.updated_at ?? undefined,
    syncBaseUpdatedAt: row.updated_at ?? undefined,
    voidedAt: row.voided_at ?? null,
    voidedBy: row.voided_by ?? null,
    voidReason: row.void_reason ?? null,
  };
}

/** Loads the authenticated user's membership and the allowed business/menu snapshots into IndexedDB. */
export async function refreshCloudSnapshot(
  user: User
): Promise<CachedCloudIdentity> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase no está configurado.");
  const { data: adminRecord, error: adminCheckError } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (adminCheckError) throw adminCheckError;
  const isPlatformAdmin = Boolean(adminRecord);
  const { data: memberships, error: memberError } = await supabase
    .from("business_members")
    .select("business_id, role, display_name")
    .eq("user_id", user.id)
    .eq("active", true);
  if (memberError) throw memberError;
  let platformBusinesses: any[] | null = null;
  let authorizedMemberships: Array<{
    business_id: string;
    role: string;
    display_name: string | null;
  }> = [];
  if (isPlatformAdmin) {
    const { data, error } = await supabase
      .from("businesses")
      .select(
        "id,name,subtitle,ticket_footer,currency,logo,device_limit,phone,ticket_copies,operating_day_start,operating_day_end,created_at"
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    platformBusinesses = data ?? [];
    authorizedMemberships = platformBusinesses.map(business => ({
      business_id: business.id,
      role: "owner",
      display_name: "Superadministrador",
    }));
  } else {
    if (!memberships?.length)
      throw new Error("Tu cuenta todavía no tiene acceso a un negocio.");
    const deviceFingerprint = getOrCreateDeviceFingerprint();
    const deviceChecks = await Promise.all(
      memberships.map(async membership => {
        const { data, error } = await supabase.rpc("is_active_device", {
          p_business_id: membership.business_id as string,
          p_fingerprint: deviceFingerprint,
        });
        if (error) throw error;
        return data === true ? membership : null;
      })
    );
    authorizedMemberships = deviceChecks.filter(
      (membership): membership is NonNullable<typeof membership> =>
        membership !== null
    );
    if (!authorizedMemberships.length) throw new DeviceAuthorizationError();
  }
  if (!authorizedMemberships.length)
    throw new Error("No hay negocios disponibles para esta cuenta.");

  const ids = authorizedMemberships.map(
    membership => membership.business_id as string
  );
  if (navigator.onLine) {
    await syncPendingMetadata(ids);
    await syncPendingSales(user.id, ids);
  }
  const [
    { data: businesses, error: businessError },
    { data: products, error: productError },
  ] = await Promise.all([
    platformBusinesses
      ? Promise.resolve({ data: platformBusinesses, error: null })
      : supabase
          .from("businesses")
          .select(
            "id,name,subtitle,ticket_footer,currency,logo,device_limit,phone,ticket_copies,operating_day_start,operating_day_end,created_at"
          )
          .in("id", ids),
    supabase
      .from("products")
      .select(
        "id,business_id,name,category,price,icon,image_url,description,variants,ingredients,extras,active"
      )
      .in("business_id", ids),
  ]);
  if (businessError) throw businessError;
  if (productError) throw productError;
  const remoteSales: any[] = [];
  const salesPageSize = 500;
  const legacySaleSelect = "id,business_id,device_id,folio,sold_at,cashier_user_id,cashier_name,items,total,shipping_fee,delivery_type,customer_name,delivery_address,payment_status,paid_at,payment_method,cash_received,change_given,updated_at,voided_at,voided_by,void_reason";
  let saleSelect = SALE_SELECT;
  for (let offset = 0; ; offset += salesPageSize) {
    let { data: page, error: salesError } = await supabase
      .from("sales")
      .select(saleSelect)
      .in("business_id", ids)
      .order("sold_at", { ascending: false })
      .range(offset, offset + salesPageSize - 1);
    if (
      salesError &&
      saleSelect === SALE_SELECT &&
      /customer_phone|column .* does not exist/i.test(salesError.message)
    ) {
      saleSelect = legacySaleSelect;
      ({ data: page, error: salesError } = await supabase
        .from("sales")
        .select(saleSelect)
        .in("business_id", ids)
        .order("sold_at", { ascending: false })
        .range(offset, offset + salesPageSize - 1));
    }
    if (salesError) throw salesError;
    remoteSales.push(...(page ?? []));
    if (!page || page.length < salesPageSize) break;
  }
  const [pendingBusinesses, pendingProducts] = await Promise.all([
    db.businesses.filter(row => Boolean(row.cloudPending)).toArray(),
    db.products.filter(row => Boolean(row.cloudPending)).toArray(),
  ]);
  const pendingBusinessById = new Map(
    pendingBusinesses.map(row => [row.id, row])
  );
  const pendingProductById = new Map(pendingProducts.map(row => [row.id, row]));
  const localBusinesses = (businesses ?? []).map(
    (row: any) => pendingBusinessById.get(String(row.id)) ?? fromBusiness(row)
  );
  const localProducts = (products ?? []).map(
    (row: any) => pendingProductById.get(String(row.id)) ?? fromProduct(row)
  );
  for (const row of pendingBusinesses)
    if (!localBusinesses.some(business => business.id === row.id))
      localBusinesses.push(row);
  for (const row of pendingProducts)
    if (!localProducts.some(product => product.id === row.id))
      localProducts.push(row);
  const existingSales = await db.sales
    .filter(sale => ids.includes(sale.businessId))
    .toArray();
  const existingSalesById = new Map(existingSales.map(sale => [sale.id, sale]));
  const localSales: Sale[] = (remoteSales ?? []).map((row: any) => {
    const existing = existingSalesById.get(String(row.id));
    if (
      existing &&
      ["pending", "conflict"].includes(existing.syncStatus)
    )
      return existing;
    // A failed local attempt is no longer authoritative once the same sale
    // exists in Supabase. Use the remote row so stale totals/statuses cannot
    // hide or replace the confirmed cloud sale. Pending and conflict rows are
    // handled above and remain protected from overwrite.
    return {
      id: String(row.id),
      businessId: String(row.business_id),
      folio: row.folio,
      createdAt: row.sold_at,
      items: row.items ?? [],
      total: Number(row.total),
      paymentMethod: row.payment_method,
      received: Number(row.cash_received ?? 0),
      change: Number(row.change_given ?? 0),
      shippingFee: Number(row.shipping_fee ?? 0),
      deliveryType:
        row.delivery_type ??
        ((Number(row.shipping_fee) || 0) > 0 || Boolean(row.delivery_address)
          ? "delivery"
          : "pickup"),
      customerName: row.customer_name ?? "",
      customerPhone: row.customer_phone ?? "",
      deliveryAddress: row.delivery_address ?? "",
      paymentStatus: row.payment_status ?? "paid",
      paidAt: row.paid_at ?? row.sold_at,
      cashierId: row.cashier_user_id ?? "",
      cashierName: row.cashier_name ?? "",
      deviceId: row.device_id,
      syncStatus: "synced" as const,
      updatedAt: row.updated_at ?? undefined,
      syncBaseUpdatedAt: row.updated_at ?? undefined,
      voidedAt: row.voided_at ?? null,
      voidedBy: row.voided_by ?? null,
      voidReason: row.void_reason ?? null,
    };
  });
  for (const sale of existingSales) {
    if (
      !localSales.some(remote => remote.id === sale.id) &&
      sale.syncStatus !== "synced"
    )
      localSales.push(sale);
  }
  await db.transaction("rw", db.businesses, db.products, db.sales, async () => {
    await db.businesses.bulkPut(localBusinesses);
    await db.products.bulkPut(localProducts);
    if (localSales.length) await db.sales.bulkPut(localSales);
  });
  const storedSales = await db.sales
    .filter(sale => ids.includes(sale.businessId))
    .count();
  const access: BusinessAccess[] = authorizedMemberships
    .map(membership => ({
      businessId: membership.business_id as string,
      role: membership.role as BusinessAccess["role"],
      displayName: membership.display_name || "",
    }))
    .filter(entry =>
      localBusinesses.some(business => business.id === entry.businessId)
    );
  if (!access.length)
    throw new Error("No hay negocios disponibles para esta cuenta.");
  const identity: CachedCloudIdentity = {
    userId: user.id,
    email:
      user.email && !user.email.endsWith(".invalid")
        ? user.email
        : (user.phone ?? user.user_metadata?.login_username ?? ""),
    displayName:
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.user_metadata?.display_name ||
      access[0].displayName ||
      user.phone ||
      user.user_metadata?.login_username ||
      "Usuario",
    access,
    isPlatformAdmin,
    cloudSalesDiagnostics: {
      received: remoteSales.length,
      stored: storedSales,
      businessIds: ids,
      fetchedAt: new Date().toISOString(),
    },
    savedAt: new Date().toISOString(),
  };
  saveCachedIdentity(identity);
  return identity;
}

function saleToRemote(sale: Sale, userId: string) {
  return {
    id: sale.id,
    business_id: sale.businessId,
    device_id: sale.deviceId,
    folio: sale.folio,
    sold_at: sale.createdAt,
    cashier_user_id: sale.cashierId || userId,
    cashier_name: sale.cashierName,
    items: sale.items,
    total: sale.total,
    shipping_fee: sale.shippingFee ?? 0,
    delivery_type: sale.deliveryType ?? "pickup",
    customer_name: sale.customerName ?? "",
    customer_phone: sale.customerPhone ?? "",
    delivery_address: sale.deliveryAddress ?? null,
    payment_status: sale.paymentStatus ?? "paid",
    paid_at: sale.paymentStatus === "pay_on_delivery" ? null : sale.paidAt ?? sale.createdAt,
    payment_method: sale.paymentMethod,
    cash_received: sale.received,
    change_given: sale.change,
    voided_at: sale.voidedAt ?? null,
    void_reason: sale.voidReason ?? null,
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function remoteSaleMatches(row: any, sale: Sale, userId: string): boolean {
  const expected = saleToRemote(sale, userId);
  const comparable = [
    ["business_id", expected.business_id],
    ["device_id", expected.device_id],
    ["folio", expected.folio],
    ["sold_at", expected.sold_at],
    ["cashier_user_id", expected.cashier_user_id],
    ["cashier_name", expected.cashier_name],
    ["total", expected.total],
    ["shipping_fee", expected.shipping_fee],
    ["delivery_type", expected.delivery_type],
    ["customer_name", expected.customer_name],
    ["customer_phone", expected.customer_phone],
    ["delivery_address", expected.delivery_address],
    ["payment_status", expected.payment_status],
    ["paid_at", expected.paid_at],
    ["payment_method", expected.payment_method],
    ["cash_received", expected.cash_received],
    ["change_given", expected.change_given],
    ["void_reason", expected.void_reason],
  ] as const;
  return (
    comparable.every(([key, value]) => {
      const actual = row[key] ?? null;
      const wanted = value ?? null;
      if (key === "total" || key === "shipping_fee" || key === "cash_received" || key === "change_given")
        return Number(actual) === Number(wanted);
      if (key === "sold_at" || key === "paid_at")
        return actual == null || wanted == null
          ? actual == null && wanted == null
          : new Date(actual).getTime() === new Date(wanted).getTime();
      return actual === wanted;
    }) &&
    stableJson(row.items ?? []) === stableJson(expected.items) &&
    Boolean(row.voided_at) === Boolean(sale.voidedAt)
  );
}

const SALE_SELECT =
  "id,business_id,device_id,folio,sold_at,cashier_user_id,cashier_name,items,total,shipping_fee,delivery_type,customer_name,customer_phone,delivery_address,payment_status,paid_at,payment_method,cash_received,change_given,updated_at,voided_at,voided_by,void_reason";

export async function resolveSaleConflict(
  saleId: string,
  choice: "remote" | "local"
): Promise<void> {
  const local = await db.sales.get(saleId);
  if (!local) throw new Error("No se encontró la copia local de la venta.");
  const { data, error } = await requireClient()
    .from("sales")
    .select(SALE_SELECT)
    .eq("id", saleId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("La venta ya no está disponible en la nube.");
  if (choice === "remote") {
    await db.sales.put(saleFromRemote(data));
  } else {
    await db.sales.put({
      ...local,
      syncStatus: "pending",
      syncError: undefined,
      syncBaseUpdatedAt: data.updated_at,
    });
  }
}

/** Inserts once, updates only against the version last seen, and retains concurrent edits for explicit review. */
export async function syncPendingSales(
  userId: string,
  businessIds: string[]
): Promise<{ synced: number; failed: number }> {
  const supabase = getSupabaseClient();
  if (!supabase || !navigator.onLine) return { synced: 0, failed: 0 };
  const authorizedIds = new Set(businessIds);
  const localSales = await db.sales.toArray();
  const pending = localSales.filter(
    sale =>
      authorizedIds.has(sale.businessId) &&
      (sale.syncStatus === "pending" || sale.syncStatus === "failed")
  );
  let synced = 0;
  let failed = 0;
  for (const sale of pending) {
    try {
      const existing = await supabase
        .from("sales")
        .select(SALE_SELECT)
        .eq("id", sale.id)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (
        shouldBlockCrossUserSaleInsert(
          sale.cashierId,
          userId,
          Boolean(existing.data)
        )
      ) {
        await db.sales.update(sale.id, {
          syncStatus: "failed",
          syncError:
            "Esta venta aún no existe en la nube. Inicia sesión con la cuenta que la registró para sincronizarla sin cambiar su autor.",
        });
        failed += 1;
        continue;
      }

      let saved: any = null;
      if (!existing.data) {
        const inserted = await supabase
          .from("sales")
          .insert(saleToRemote(sale, userId))
          .select(SALE_SELECT)
          .maybeSingle();
        if (!inserted.error && inserted.data) saved = inserted.data;
        else {
          // A previous timed-out insert may have committed; confirm its exact payload before retrying.
          const afterInsert = await supabase
            .from("sales")
            .select(SALE_SELECT)
            .eq("id", sale.id)
            .maybeSingle();
          if (afterInsert.error) throw inserted.error ?? afterInsert.error;
          if (afterInsert.data && remoteSaleMatches(afterInsert.data, sale, userId))
            saved = afterInsert.data;
          else if (afterInsert.data)
            throw new Error("conflict:La venta ya existe con datos distintos en la nube.");
          else throw inserted.error;
        }
      } else if (remoteSaleMatches(existing.data, sale, userId)) {
        saved = existing.data;
      } else if (!sale.syncBaseUpdatedAt) {
        throw new Error("conflict:No hay una versión base para verificar esta edición local.");
      } else if (existing.data.updated_at !== sale.syncBaseUpdatedAt) {
        throw new Error("conflict:La venta cambió en otro equipo; se conservó la copia local para revisión.");
      } else {
        const updated = await supabase
          .from("sales")
          .update(saleToRemote(sale, userId))
          .eq("id", sale.id)
          .eq("updated_at", sale.syncBaseUpdatedAt)
          .select(SALE_SELECT)
          .maybeSingle();
        if (updated.error) throw updated.error;
        if (!updated.data)
          throw new Error("conflict:La venta cambió durante la sincronización; se conservó la copia local.");
        saved = updated.data;
      }

      await db.sales.update(sale.id, {
        syncStatus: "synced",
        syncError: undefined,
        syncedAt: new Date().toISOString(),
        updatedAt: saved.updated_at ?? sale.updatedAt,
        syncBaseUpdatedAt: saved.updated_at ?? sale.syncBaseUpdatedAt,
        voidedAt: saved.voided_at ?? null,
        voidedBy: saved.voided_by ?? sale.voidedBy ?? null,
        voidReason: saved.void_reason ?? sale.voidReason ?? null,
      });
      synced += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error al sincronizar";
      console.error("Error sincronizando venta offline", {
        saleId: sale.id,
        folio: sale.folio,
        status: message.startsWith("conflict:") ? "conflict" : "failed",
        message,
      });
      await db.sales.update(sale.id, {
        syncStatus: message.startsWith("conflict:") ? "conflict" : "failed",
        syncError: message.replace(/^conflict:/, ""),
      });
      failed += 1;
    }
  }
  return { synced, failed };
}

export async function createDeviceActivation(
  businessId: string,
  deviceLimit: number
): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase || !navigator.onLine)
    throw new Error("Conéctate a internet para crear una activación.");
  const user = await getCurrentUser();
  if (!user) throw new Error("Inicia sesión primero.");
  const active = await supabase
    .from("devices")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("active", true);
  if (active.error) throw active.error;
  if ((active.count ?? 0) >= deviceLimit)
    throw new Error(
      "Ya se alcanzó el límite de equipos. Aumenta el cupo antes de crear otro QR."
    );
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join(
    ""
  );
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  const tokenHash = Array.from(new Uint8Array(digest), b =>
    b.toString(16).padStart(2, "0")
  ).join("");
  const { error } = await supabase.from("device_activations").insert({
    business_id: businessId,
    token_hash: tokenHash,
    expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    created_by: user.id,
  });
  if (error) throw error;
  return `${location.origin}/activate?token=${encodeURIComponent(token)}`;
}

export async function consumeDeviceActivation(token: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || !navigator.onLine)
    throw new Error("La activación necesita conexión a internet.");
  const user = await getCurrentUser();
  if (!user)
    throw new Error(
      "Inicia sesión con una cuenta miembro del negocio o con la cuenta superadministradora antes de activar este equipo."
    );
  const deviceId = getOrCreateDeviceFingerprint();
  const { error } = await supabase.rpc("consume_device_activation", {
    p_token: token,
    p_device_fingerprint: deviceId,
    p_label: navigator.userAgent.slice(0, 80) || "Caja",
  });
  if (error) throw error;
  localStorage.removeItem("antojitos-device-activation");
}

export async function isDeviceActive(
  businessId: string,
  fingerprint: string
): Promise<boolean> {
  const { data, error } = await requireClient().rpc("is_active_device", {
    p_business_id: businessId,
    p_fingerprint: fingerprint,
  });
  if (error) throw error;
  return data === true;
}

export async function setPlatformDeviceLimit(
  businessId: string,
  deviceLimit: number
): Promise<void> {
  const { error } = await requireClient().rpc("set_platform_device_limit", {
    p_business_id: businessId,
    p_device_limit: deviceLimit,
  });
  if (error) throw error;
}

export type CloudMember = {
  user_id: string;
  role: BusinessAccess["role"];
  active: boolean;
  display_name: string;
  created_at: string;
};
export type CloudDevice = {
  id: string;
  device_fingerprint: string;
  label: string;
  active: boolean;
  activated_at: string;
  last_seen_at: string | null;
};

function requireClient(): SupabaseClient {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase no está configurado.");
  return supabase;
}

export async function saveBusinessToCloud(business: Business): Promise<void> {
  const { error } = await requireClient()
    .from("businesses")
    .update({
      name: business.name,
      subtitle: business.subtitle,
      ticket_footer: business.footer,
      currency: business.currency,
      logo: business.logo,
      phone: business.phone?.trim() ?? "",
      ticket_copies: business.ticketCopies === 1 ? 1 : 2,
      operating_day_start: business.operatingDayStart ?? "17:00",
      operating_day_end: business.operatingDayEnd ?? "02:00",
      updated_at: new Date().toISOString(),
    })
    .eq("id", business.id);
  if (error) throw error;
}

export async function saveProductToCloud(product: LocalProduct): Promise<void> {
  const { error } = await requireClient()
    .from("products")
    .upsert(
      {
        id: product.id,
        business_id: product.businessId,
        name: product.name,
        category: product.category,
        price: product.price,
        icon: product.icon || "🍽️",
        image_url: product.image || null,
        description: product.desc || "",
        variants: product.variants || [],
        ingredients: product.ingredients || [],
        extras: product.extras || [],
        active: product.active,
      },
      { onConflict: "id" }
    );
  if (error) throw error;
}

export async function deleteProductFromCloud(
  product: LocalProduct
): Promise<void> {
  const { error } = await requireClient()
    .from("products")
    .delete()
    .eq("id", product.id)
    .eq("business_id", product.businessId);
  if (error) throw error;
}

export async function listBusinessMembers(
  businessId: string
): Promise<CloudMember[]> {
  const { data, error } = await requireClient()
    .from("business_members")
    .select("user_id,role,active,display_name,created_at")
    .eq("business_id", businessId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CloudMember[];
}

export type BusinessMemberInvite = {
  mode: "email" | "whatsapp" | "manual";
  displayName: string;
  email?: string;
  phone?: string;
  username?: string;
  role: "manager" | "cashier";
};
export type BusinessMemberInviteResult = {
  invited: boolean;
  mode: BusinessMemberInvite["mode"];
  display_name: string;
  email?: string;
  phone?: string;
  username?: string;
  temporary_password?: string;
  existing_account?: boolean;
};
export async function inviteBusinessMember(
  businessId: string,
  invite: BusinessMemberInvite
): Promise<BusinessMemberInviteResult> {
  const { data, error } = await requireClient().functions.invoke(
    "invite-business-member",
    {
      body: {
        business_id: businessId,
        mode: invite.mode,
        display_name: invite.displayName.trim(),
        email: invite.email?.trim(),
        phone: invite.phone?.trim(),
        username: invite.username?.trim(),
        role: invite.role,
      },
    }
  );
  if (error) throw error;
  return data as BusinessMemberInviteResult;
}

export async function setBusinessMemberActive(
  businessId: string,
  userId: string,
  active: boolean
): Promise<void> {
  const { error } = await requireClient()
    .from("business_members")
    .update({ active })
    .eq("business_id", businessId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function renameBusinessMember(
  businessId: string,
  userId: string,
  displayName: string
): Promise<void> {
  const { error } = await requireClient()
    .from("business_members")
    .update({ display_name: displayName.trim() })
    .eq("business_id", businessId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function listBusinessDevices(
  businessId: string
): Promise<CloudDevice[]> {
  const { data, error } = await requireClient()
    .from("devices")
    .select("id,device_fingerprint,label,active,activated_at,last_seen_at")
    .eq("business_id", businessId)
    .order("activated_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CloudDevice[];
}

export async function setBusinessDeviceActive(
  businessId: string,
  deviceId: string,
  active: boolean
): Promise<void> {
  const { error } = await requireClient()
    .from("devices")
    .update({ active })
    .eq("business_id", businessId)
    .eq("id", deviceId);
  if (error) throw error;
}

/** Retries offline edits to permitted business profiles and menus; pending rows are retained on any error. */
export async function syncPendingMetadata(
  businessIds: string[]
): Promise<{ synced: number; failed: number }> {
  const supabase = getSupabaseClient();
  if (!supabase || !navigator.onLine) return { synced: 0, failed: 0 };
  const allowed = new Set(businessIds);
  let synced = 0;
  let failed = 0;
  const [businesses, products] = await Promise.all([
    db.businesses.toArray(),
    db.products.toArray(),
  ]);
  for (const business of businesses.filter(
    row => row.cloudPending && allowed.has(row.id)
  )) {
    try {
      await saveBusinessToCloud(business);
      await db.businesses.update(business.id, { cloudPending: false });
      synced++;
    } catch {
      failed++;
    }
  }
  for (const product of products.filter(
    row => row.cloudPending && allowed.has(row.businessId)
  )) {
    try {
      await saveProductToCloud(product);
      await db.products.update(product.id, { cloudPending: false });
      synced++;
    } catch {
      failed++;
    }
  }
  return { synced, failed };
}
