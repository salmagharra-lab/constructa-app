// CONSTRUCTA backend: a small JSON API next to the Next.js frontend.
// Security still lives in the database: requests are made with the anon key and the
// caller's Supabase access token, so Row Level Security decides what each user sees.
import express from "express";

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

app.use((_req, res) => res.status(404).json({ error: "not_found" }));

app.listen(PORT, () => {
  console.log(`constructa-backend listening on port ${PORT}`);
});
