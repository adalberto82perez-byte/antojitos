import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "authentication_required" });

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
  if (!url || !publishableKey || !serviceKey) return json(500, { error: "function_environment_missing" });

  const callerClient = createClient(url, publishableKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user: caller }, error: authError } = await callerClient.auth.getUser(token);
  if (authError || !caller) return json(401, { error: "invalid_session" });

  let payload: { business_id?: string; email?: string; role?: string };
  try { payload = await request.json(); } catch { return json(400, { error: "invalid_json" }); }
  const businessId = payload.business_id?.trim();
  const email = payload.email?.trim().toLowerCase();
  const role = payload.role;
  if (!businessId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["manager", "cashier"].includes(role ?? "")) {
    return json(400, { error: "invalid_input" });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: callerMembership, error: membershipError } = await admin.from("business_members")
    .select("role,active").eq("business_id", businessId).eq("user_id", caller.id).maybeSingle();
  if (membershipError) return json(500, { error: "membership_lookup_failed" });
  if (!callerMembership?.active || !["owner", "manager"].includes(callerMembership.role)) return json(403, { error: "business_admin_required" });
  if (callerMembership.role === "manager" && role !== "cashier") return json(403, { error: "manager_can_invite_cashiers_only" });

  const { data: found, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) return json(500, { error: "user_lookup_failed" });
  let invitedUser = found.users.find((candidate) => candidate.email?.toLowerCase() === email);
  if (!invitedUser) {
    const origin = request.headers.get("origin");
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, origin ? { redirectTo: `${origin}/login` } : undefined);
    if (error || !data.user) return json(400, { error: error?.message ?? "invite_failed" });
    invitedUser = data.user;
  }

  if (invitedUser.id === caller.id) return json(403, { error: "cannot_change_own_membership" });
  const { data: existingMembership, error: existingError } = await admin.from("business_members")
    .select("role").eq("business_id", businessId).eq("user_id", invitedUser.id).maybeSingle();
  if (existingError) return json(500, { error: "target_membership_lookup_failed" });
  if (existingMembership?.role === "owner") return json(403, { error: "cannot_change_owner_membership" });
  if (callerMembership.role === "manager" && existingMembership && existingMembership.role !== "cashier") {
    return json(403, { error: "manager_can_manage_cashiers_only" });
  }

  const { error: upsertError } = await admin.from("business_members").upsert({
    business_id: businessId, user_id: invitedUser.id, role, active: true, display_name: email,
  }, { onConflict: "business_id,user_id" });
  if (upsertError) return json(500, { error: "membership_save_failed" });
  return json(200, { invited: true, email, role });
});
