// End-to-end check of the Neon wiring against a running app: node scripts/neon-e2e.mjs [baseUrl]
// Needs the app running and frontend/.env.local (for NEON_REALTIME_URL). Creates one throwaway user.
import { createRealtimeClient } from "@neon/realtime/client";

const base = process.argv[2] ?? "http://localhost:3100";
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
async function api(path, init = {}, useJar = true) {
  const headers = { ...(init.headers ?? {}) };
  if (init.body) headers["content-type"] = "application/json";
  if (useJar && jar.size) headers.cookie = cookieHeader();
  const res = await fetch(base + path, { ...init, headers });
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    const [k, v] = [pair.slice(0, i), pair.slice(i + 1)];
    if (/max-age=0/i.test(c) || v === "") jar.delete(k);
    else jar.set(k, v);
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

const stamp = Date.now();
const email = `neon-e2e-${stamp}@example.com`;
const password = `E2e-${stamp}-Pw!x9`;

// --- Postgres ---
const health = await api("/api/neon/health");
check("postgres: /api/neon/health runs SELECT 1", health.json?.postgres === true);

// --- Auth ---
check("auth: protected route rejects anonymous (401)", (await api("/api/neon/notes", { method: "POST", body: JSON.stringify({ body: "x" }) }, false)).status === 401);
const signUp = await api("/api/neon/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email, password, name: "Neon E2E" }) });
check("auth: sign-up", signUp.status === 200 && !!signUp.json?.user?.id, `status ${signUp.status}`);
const userId = signUp.json?.user?.id;
const session = await api("/api/neon/auth/get-session");
check("auth: session restored from cookie", session.json?.user?.email === email);
await api("/api/neon/auth/sign-out", { method: "POST", body: "{}" });
check("auth: sign-out clears session", (await api("/api/neon/auth/get-session")).json?.user == null);
const signIn = await api("/api/neon/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email, password }) });
check("auth: sign-in", signIn.status === 200 && signIn.json?.user?.id === userId, `status ${signIn.status}`);
check("auth: wrong password rejected", (await api("/api/neon/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email, password: "wrong-Password-1!" }) }, false)).status >= 400);

// --- Object Storage ---
const payload = `constructa neon storage e2e ${stamp}`;
const put = await api("/api/neon/files", { method: "POST", body: JSON.stringify({ filename: "check.txt", contentType: "text/plain" }) });
check("storage: presigned PUT issued under the user's prefix", !!put.json?.url && put.json.key.startsWith(`${userId}/`));
const up = await fetch(put.json.url, { method: "PUT", headers: { "content-type": "text/plain" }, body: payload });
check("storage: upload to bucket", up.ok, `status ${up.status}`);
const get = await api(`/api/neon/files?key=${encodeURIComponent(put.json.key)}`);
const down = await fetch(get.json.url);
check("storage: download returns the same bytes", down.ok && (await down.text()) === payload);
check("storage: other user's key is forbidden (403)", (await api(`/api/neon/files?key=${encodeURIComponent("someone-else/x.txt")}`)).status === 403);

// --- Realtime + Postgres writes ---
const sealed = await api("/api/neon/live", { method: "POST", body: "{}" });
check("realtime: server seals a live query", sealed.status === 200 && !!sealed.json);
check("realtime: anonymous cannot get a sealed query", (await api("/api/neon/live", { method: "POST", body: "{}" }, false)).status === 401);
const client = createRealtimeClient({ url: process.env.NEON_REALTIME_URL });
const sub = client.subscribe(sealed.json);
const waitFor = (pred, ms = 15000) =>
  new Promise((resolve) => {
    const t = setTimeout(() => resolve(false), ms);
    const off = sub.onChange((snap) => { if (pred(snap)) { clearTimeout(t); off(); resolve(true); } });
    if (pred(sub.getSnapshot())) { clearTimeout(t); off(); resolve(true); }
  });
check("realtime: initial result is live and empty", await waitFor((s) => s.status === "live" && Array.isArray(s.data) && s.data.length === 0));
const note = await api("/api/neon/notes", { method: "POST", body: JSON.stringify({ body: `hello ${stamp}` }) });
check("postgres: insert note via API", note.status === 201 && !!note.json?.id, `status ${note.status}`);
check("realtime: subscriber receives the new row", await waitFor((s) => s.data?.some((r) => r.id === note.json?.id && r.body === `hello ${stamp}`)));
sub.unsubscribe(); client.close();

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
