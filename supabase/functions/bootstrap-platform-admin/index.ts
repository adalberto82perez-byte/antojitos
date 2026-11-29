// One-time bootstrap already completed for the explicitly authorized owner email.
// Keep the function JWT-protected and permanently closed; do not re-open public bootstrap.
const headers = { "Content-Type": "application/json" };
Deno.serve((request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...headers, "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" } });
  return new Response(JSON.stringify({ error: "bootstrap_closed" }), { status: 409, headers });
});
