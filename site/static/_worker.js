// The feedback form's endpoint (spec 074), run by Cloudflare Pages. _routes.json sends only /api/feedback here.
// It keeps what the form shows and nothing else: no address, no cookie, no browser name.
const KINDS = ["problem", "idea", "praise"];
const PLATFORMS = ["android", "ios", "mac", "windows", "linux", "web"];
const MAX_BYTES = 16_000;
// ponytail: one cap for everyone, so no address is needed to count. A flood would block real messages for the
// hour; add a Cloudflare rate limiting rule on this path if that happens.
const PER_HOUR = 100;
const HOUR = 3600;
const YEAR = 365 * 86_400;

/** @param {number} status */
const reply = (status) => Response.json({ ok: status === 200 }, { status, headers: { "Cache-Control": "no-store" } });

/** Text without control or direction marks, which could drive the terminal that prints it. @param {unknown} v */
const clean = (v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\0-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "").trim() : "");

/** @param {Request} request @param {any} env FEEDBACK is the D1 database, missing until it is connected */
async function save(request, env) {
  if (request.method !== "POST") return reply(405);
  if (request.headers.get("Origin") !== new URL(request.url).origin) return reply(403);
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return reply(415);
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES) return reply(413);
  const text = await request.text();
  if (text.length > MAX_BYTES) return reply(413);
  let f;
  try {
    f = JSON.parse(text);
  } catch {
    return reply(400);
  }
  const message = clean(f?.message);
  const contact = clean(f?.contact).replaceAll("\n", "");
  if (!KINDS.includes(f?.kind) || message.length < 3 || message.length > 2000 || contact.length > 100) return reply(400);
  if (f.website) return reply(200); // the hidden field: only a bot fills it
  if (!env.FEEDBACK) return reply(503);
  const version = /^\d{1,3}(\.\d{1,3}){2}$/.test(f.version) ? f.version : "";
  const platform = PLATFORMS.includes(f.platform) ? f.platform : "";
  const now = Math.floor(Date.now() / 1000);
  try {
    const recent = await env.FEEDBACK.prepare("SELECT COUNT(*) AS n FROM feedback WHERE at > ?").bind(now - HOUR).first("n");
    if (recent >= PER_HOUR) return reply(429);
    // Before the insert, so a failure never says "not sent" about a message that was kept.
    await env.FEEDBACK.prepare("DELETE FROM feedback WHERE at < ?").bind(now - YEAR).run();
    await env.FEEDBACK.prepare("INSERT INTO feedback (at, kind, message, contact, version, platform) VALUES (?, ?, ?, ?, ?, ?)").bind(now, f.kind, message, contact, version, platform).run();
  } catch {
    return reply(503);
  }
  return reply(200);
}

export default {
  /** @param {Request} request @param {any} env */
  fetch: (request, env) => (new URL(request.url).pathname === "/api/feedback" ? save(request, env) : env.ASSETS.fetch(request)),
};
