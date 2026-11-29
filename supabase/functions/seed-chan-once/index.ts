// Post-seed endpoint; after the initial run, deploy this closed version with JWT required.
const headers = { "Content-Type": "application/json" };
Deno.serve((request: Request) => new Response(JSON.stringify({ error: "seed_already_closed" }), { status: 409, headers }));
