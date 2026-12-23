// Smoke test of the Neon services on the linked branch (reads frontend/.env.local):
//   set -a; . ./.env.local; set +a; node scripts/neon-e2e.mjs
// Postgres, Neon Auth + Data API, Object Storage and Realtime. Creates one throwaway user, one object under
// e2e-smoke/ in the task-photos bucket and one temporary table; the table and object are removed at the end.
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createRealtime, rawSql } from "@neon/realtime/server";
import { createRealtimeClient } from "@neon/realtime/client";
import pg from "pg";

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};
const need = (k) => process.env[k] ?? (console.error(`Missing ${k} (run neon env pull)`), process.exit(2));
const stamp = Date.now();

// --- Postgres (direct, owner role) ---
const db = new pg.Client({
  connectionString: need("DATABASE_URL_UNPOOLED").replace(/sslmode=(require|prefer|verify-ca)/, "sslmode=verify-full"),
});
await db.connect();
check("postgres: SELECT 1", (await db.query("select 1 as ok")).rows[0].ok === 1);

// --- Neon Auth (REST) + Data API ---
const auth = need("NEON_AUTH_BASE_URL").replace(/\/$/, "");
const origin = "http://localhost:3000"; // trusted by default
const email = `neon-e2e-${stamp}@example.com`;
const password = `E2e-${stamp}-Pw!x9`;
const signUp = await fetch(`${auth}/sign-up/email`, {
  method: "POST",
  headers: { origin, "content-type": "application/json" },
  body: JSON.stringify({ email, password, name: "Neon E2E" }),
});
const cookie = signUp.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
check("auth: sign-up issues a session", signUp.ok && !!cookie, `status ${signUp.status}`);
const tokenRes = await fetch(`${auth}/token`, { headers: { origin, cookie } });
const token = (await tokenRes.json().catch(() => ({}))).token;
check("auth: JWT issued", !!token);
const api = need("NEON_DATA_API_URL").replace(/\/$/, "");
const anon = await fetch(`${api}/projects?select=id`);
check("data api: request without a token is rejected", anon.status === 401 || anon.status === 403, `status ${anon.status}`);
const authed = await fetch(`${api}/projects?select=id`, { headers: { authorization: `Bearer ${token}` } });
const rows = await authed.json().catch(() => null);
check("data api: signed-in user reads only own projects (RLS, empty for a new user)", authed.ok && Array.isArray(rows) && rows.length === 0, `status ${authed.status}`);

// --- Object Storage (private bucket) ---
const s3 = new S3Client({ forcePathStyle: true });
const key = `e2e-smoke/${stamp}.txt`;
const payload = `constructa storage smoke ${stamp}`;
try {
  await s3.send(new PutObjectCommand({ Bucket: "task-photos", Key: key, Body: payload, ContentType: "text/plain" }));
  const got = await s3.send(new GetObjectCommand({ Bucket: "task-photos", Key: key }));
  check("storage: write then read the same bytes", (await got.Body.transformToString()) === payload);
  const anonGet = await fetch(`${need("AWS_ENDPOINT_URL_S3")}/task-photos/${key}`);
  check("storage: bucket is private (anonymous read denied)", anonGet.status === 401 || anonGet.status === 403, `status ${anonGet.status}`);
} catch (e) {
  check("storage: write then read the same bytes", false, e.message);
} finally {
  await s3.send(new DeleteObjectCommand({ Bucket: "task-photos", Key: key })).catch(() => {});
}

// --- Realtime ---
const table = `e2e_smoke_${stamp}`;
await db.query(`create table public.${table} (id serial primary key, body text not null)`);
try {
  const rt = createRealtime({ secret: need("NEON_REALTIME_SECRET"), db: "neondb" });
  const sealed = await rt.seal({ query: rawSql(`SELECT id, body FROM ${table} ORDER BY id`) });
  const client = createRealtimeClient({ url: need("NEON_REALTIME_URL") });
  const sub = client.subscribe(sealed);
  const waitFor = (pred, ms = 15000) =>
    new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), ms);
      const done = (v) => (clearTimeout(t), off(), resolve(v));
      const off = sub.onChange((s) => pred(s) && done(true));
      if (pred(sub.getSnapshot())) done(true);
    });
  check("realtime: initial result is live and empty", await waitFor((s) => s.status === "live" && s.data?.length === 0));
  await db.query(`insert into public.${table} (body) values ($1)`, [`hello ${stamp}`]);
  check("realtime: subscriber receives the new row", await waitFor((s) => s.data?.some((r) => r.body === `hello ${stamp}`)));
  sub.unsubscribe();
  client.close();
  rt.close?.();
} catch (e) {
  check("realtime: subscribe", false, e.message);
} finally {
  await db.query(`drop table if exists public.${table}`);
  await db.end();
}

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
