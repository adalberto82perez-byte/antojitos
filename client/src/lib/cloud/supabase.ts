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
        "id,name,subtitle,ticket_footer,currency,logo,device_limit,phone,ticket_copies,created_at"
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
  if (navigator.onLine) await syncPendingMetadata(ids);
  const [
    { data: businesses, error: businessError },
    { data: products, error: productError },
  ] = await Promise.all([
    platformBusinesses
      ? Promise.resolve({ data: platformBusinesses, error: null })
      : supabase
          .from("businesses")
          .select(
            "id,name,subtitle,ticket_footer,currency,logo,device_limit,phone,ticket_copies,created_at"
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
  const { data: remoteSales, error: salesError } = await supabase
    .from("sales")
    .select(
      "id,business_id,device_id,folio,sold_at,cashier_user_id,cashier_name,items,total,shipping_fee,delivery_address,payment_method,cash_received,change_given,updated_at,voided_at,voided_by,void_reason"
    )
    .in("business_id", ids)
    .order("sold_at", { ascending: false })
    .limit(1000);
  if (salesError) throw salesError;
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
  const localSales: Sale[] = (remoteSales ?? []).map((row: any) => ({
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
    deliveryAddress: row.delivery_address ?? "",
    cashierId: row.cashier_user_id ?? "",
    cashierName: row.cashier_name ?? "",
    deviceId: row.device_id,
    syncStatus: "synced" as const,
    updatedAt: row.updated_at ?? undefined,
    voidedAt: row.voided_at ?? null,
    voidedBy: row.voided_by ?? null,
    voidReason: row.void_reason ?? null,
  }));
  await db.transaction("rw", db.businesses, db.products, db.sales, async () => {
    await db.businesses.bulkPut(localBusinesses);
    await db.products.bulkPut(localProducts);
    if (localSales.length) await db.sales.bulkPut(localSales);
  });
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
    cashier_user_id: userId,
    cashier_name: sale.cashierName,
    items: sale.items,
    total: sale.total,
    shipping_fee: sale.shippingFee ?? 0,
    delivery_address: sale.deliveryAddress ?? null,
    payment_method: sale.paymentMethod,
    cash_received: sale.received,
    change_given: sale.change,
  };
}

/** Idempotent retry: the sale UUID is the Postgres primary key and duplicate retries do not create a second sale. */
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
    if (sale.cashierId && sale.cashierId !== userId) {
      await db.sales.update(sale.id, { syncStatus: "failed" });
      failed += 1;
      continue;
    }
    const { error } = await supabase
      .from("sales")
      .upsert(saleToRemote(sale, userId), {
        onConflict: "id",
        ignoreDuplicates: true,
      });
    if (error) {
      await db.sales.update(sale.id, { syncStatus: "failed" });
      failed += 1;
    } else {
      await db.sales.update(sale.id, {
        syncStatus: "synced",
        syncedAt: new Date().toISOString(),
      });
      synced += 1;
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
