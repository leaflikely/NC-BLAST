// NC BLAST functions/api/card/[[path]].js | last updated: 2026-12-27 | custom address | 2026-12-26 | card design | player cards (flag 1041).
// Runs on Cloudflare Pages at ncblast.pages.dev/api/card/... It passes player card requests on to the Worker and
// keeps the phone's secret in a cookie that page scripts cannot read. The cookie is set by the server on purpose:
// Safari can clear anything a page saves by itself after a week without a visit.
const WORKER = "https://challonge-proxy.danny61734.workers.dev";
const COOKIE = "__Host-ncbcard";
const ROUTES = { create: "POST", mine: "GET", open: "GET", save: "POST", pin: "POST", unlock: "POST", claim: "POST", design: "GET POST", image: "GET POST", link: "POST" };

function reply(data, status, extra) {
  return new Response(JSON.stringify(data), { status, headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, extra) });
}

export async function onRequest({ request, params }) {
  const url = new URL(request.url);
  const action = [].concat(params.path || []).join("/");
  if (!Object.hasOwn(ROUTES, action) || !ROUTES[action].split(" ").includes(request.method)) return reply({ ok: false, error: "Not found" }, 404);
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) return reply({ ok: false, error: "Not allowed" }, 403);

  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)__Host-ncbcard=([a-f0-9]{64})/);
  // A browser that blocks cookies keeps the secret in the open page only and sends it itself.
  const inPage = request.headers.get("X-Card-Memory") === "1";
  const token = (m && m[1]) || request.headers.get("X-Card-Token") || "";
  let data, status;
  try {
    const res = await fetch(`${WORKER}/card/${action}${url.search}`, {
      method: request.method,
      headers: { "Content-Type": "application/json", "X-Card-Token": token },
      body: request.method === "POST" ? await request.text() : undefined
    });
    status = res.status;
    data = await res.json();
  } catch (e) {
    return reply({ ok: false, error: "Could not reach the deck server" }, 502);
  }
  const keep = data.token || (data.owner ? token : "");
  if (!inPage) delete data.token;
  // 400 days is the longest browsers allow. Every visit renews it.
  return reply(data, status, keep ? { "Set-Cookie": `${COOKIE}=${keep}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax` } : {});
}
