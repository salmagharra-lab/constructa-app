// CONSTRUCTA backend: a small JSON API next to the Next.js frontend.
// Security still lives in the database: requests are made with the anon key and the
// caller's Supabase access token, so Row Level Security decides what each user sees.
import express from "express";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const FRONTEND_URL = process.env.FRONTEND_URL ?? "";
const PORT = Number(process.env.PORT) || 4000;

const app = express();
app.disable("x-powered-by");

if (FRONTEND_URL) {
  app.use((req, res, next) => {
    if (req.headers.origin === FRONTEND_URL) {
      res.setHeader("Access-Control-Allow-Origin", FRONTEND_URL);
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
}

app.get("/", (_req, res) => res.json({ service: "constructa-backend" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY) });
});

/** Supabase client acting as the caller (their access token), or null without one. */
function clientFor(req) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Shop totals (customers, products, orders, revenue). Managers only, enforced by RLS.
app.get("/api/shop/summary", async (req, res) => {
  const supabase = clientFor(req);
  if (!supabase) return res.status(401).json({ error: "unauthorized" });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return res.status(401).json({ error: "unauthorized" });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
  if (profile?.role !== "manager") return res.status(403).json({ error: "forbidden" });

  const { data, error } = await supabase.from("shop_summary").select("*").maybeSingle();
  if (error) return res.status(error.code === "42501" ? 403 : 500).json({ error: "query_failed" });
  if (!data) return res.status(403).json({ error: "forbidden" });
  res.json(data);
});

app.use((_req, res) => res.status(404).json({ error: "not_found" }));

app.listen(PORT, () => {
  console.log(`constructa-backend listening on port ${PORT}`);
});
