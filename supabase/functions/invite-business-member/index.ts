import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
type InviteMode = "email" | "whatsapp" | "manual";
type Payload = { business_id?: string; mode?: InviteMode; email?: string; phone?: string; username?: string; display_name?: string; role?: string };
function makeTemporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  return Array.from(crypto.getRandomValues(new Uint8Array(20)), byte => alphabet[byte % alphabet.length]).join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "authentication_required" });
  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
  if (!url || !publishableKey || !serviceKey) return json(500, { error: "function_environment_missing" });
  const callerClient = createClient(url, publishableKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user: caller }, error: authError } = await callerClient.auth.getUser(token);
  if (authError || !caller) return json(401, { error: "invalid_session" });

  let payload: Payload;
  try { payload = await request.json(); } catch { return json(400, { error: "invalid_json" }); }
  const businessId = payload.business_id?.trim();
  const mode = payload.mode ?? "email";
  const email = payload.email?.trim().toLowerCase();
  const role = payload.role;
  const displayName = payload.display_name?.trim() || (mode === "email" ? email?.split("@")[0] : undefined);
  const phone = payload.phone?.replace(/[\s()-]/g, "") ?? "";
  const username = payload.username?.trim().toLowerCase();
  if (!businessId || !displayName || displayName.length > 80 || !["email", "whatsapp", "manual"].includes(mode) || !["manager", "cashier"].includes(role ?? "")) return json(400, { error: "invalid_input" });
  if (mode === "email" && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return json(400, { error: "invalid_email" });
  if (mode === "whatsapp" && !/^\+[1-9]\d{7,14}$/.test(phone)) return json(400, { error: "phone_must_be_e164" });
  if (mode === "manual" && (!username || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username))) return json(400, { error: "invalid_username" });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: platformAdmin, error: platformAdminError } = await callerClient.rpc("is_platform_admin");
  if (platformAdminError) return json(500, { error: "platform_admin_check_failed" });
  const isPlatformAdmin = platformAdmin === true;
  const { data: callerMembership, error: membershipError } = await admin.from("business_members").select("role,active").eq("business_id", businessId).eq("user_id", caller.id).maybeSingle();
  if (membershipError) return json(500, { error: "membership_lookup_failed" });
  if (!isPlatformAdmin && (!callerMembership?.active || !["owner", "manager"].includes(callerMembership.role))) return json(403, { error: "business_admin_required" });
  const callerRole = isPlatformAdmin ? "owner" : callerMembership!.role;
  if (callerRole === "manager" && role !== "cashier") return json(403, { error: "manager_can_invite_cashiers_only" });

  const loginEmail = mode === "manual" ? `${username}@usuarios.antojitos.invalid` : undefined;
  const { data: found, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) return json(500, { error: "user_lookup_failed" });
  let invitedUser = found.users.find(candidate => mode === "email" ? candidate.email?.toLowerCase() === email : mode === "whatsapp" ? candidate.phone === phone : candidate.email?.toLowerCase() === loginEmail);
  const existingUser = Boolean(invitedUser);
  let createdByInvite = false;
  let temporaryPassword: string | undefined;
  if (!invitedUser && mode === "email") {
    const origin = request.headers.get("origin");
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email!, origin ? { redirectTo: `${origin}/login` } : undefined);
    if (error || !data.user) return json(400, { error: error?.message ?? "invite_failed" });
    invitedUser = data.user; createdByInvite = true;
  } else if (!invitedUser) {
    temporaryPassword = makeTemporaryPassword();
    const newUser = mode === "whatsapp"
      ? { phone, phone_confirm: true, password: temporaryPassword, user_metadata: { display_name: displayName, must_change_password: true } }
      : { email: loginEmail!, email_confirm: true, password: temporaryPassword, user_metadata: { login_username: username, display_name: displayName, must_change_password: true } };
    const { data, error } = await admin.auth.admin.createUser(newUser);
    if (error || !data.user) return json(400, { error: error?.message ?? "account_create_failed" });
    invitedUser = data.user; createdByInvite = true;
  }
  if (invitedUser.id === caller.id) return json(403, { error: "cannot_change_own_membership" });
  const { data: existingMembership, error: existingError } = await admin.from("business_members").select("role").eq("business_id", businessId).eq("user_id", invitedUser.id).maybeSingle();
  if (existingError) { if (createdByInvite) await admin.auth.admin.deleteUser(invitedUser.id); return json(500, { error: "target_membership_lookup_failed" }); }
  if (existingMembership?.role === "owner" || (callerRole === "manager" && existingMembership && existingMembership.role !== "cashier")) {
    if (createdByInvite) await admin.auth.admin.deleteUser(invitedUser.id);
    return json(403, { error: existingMembership?.role === "owner" ? "cannot_change_owner_membership" : "manager_can_manage_cashiers_only" });
  }
  const { error: upsertError } = await admin.from("business_members").upsert({ business_id: businessId, user_id: invitedUser.id, role, active: true, display_name: displayName }, { onConflict: "business_id,user_id" });
  if (upsertError) { if (createdByInvite) await admin.auth.admin.deleteUser(invitedUser.id); return json(500, { error: "membership_save_failed" }); }
  return json(200, { invited: true, mode, role, display_name: displayName, email: mode === "email" ? email : undefined, phone: mode === "whatsapp" ? phone : undefined, username: mode === "manual" ? username : undefined, temporary_password: temporaryPassword, existing_account: existingUser });
});
