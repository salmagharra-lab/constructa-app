// CONSTRUCTA backend: a small JSON API next to the Next.js frontend.
// Security still lives in the database: every query goes to the Neon Data API with the
// caller's own token, so Row Level Security decides what each user sees.
import express from "express";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { localToday } from "./time.js";

const NEON_DATA_API_URL = (process.env.NEON_DATA_API_URL ?? "").replace(/\/+$/, "");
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
  res.json({ status: "ok", neonConfigured: Boolean(NEON_DATA_API_URL) });
});

function bearer(req) {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/** User id from the token. Not verified here: the Data API rejects a forged token on the first query. */
function userIdOf(token) {
  try {
    const { sub } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}

// Totals over all of the manager's projects: projects, workers on site now, today's tasks, overdue tasks.
app.get("/api/overview", async (req, res) => {
  const token = bearer(req);
  const userId = userIdOf(token);
  if (!userId || !NEON_DATA_API_URL) return res.status(401).json({ error: "unauthorized" });

  const db = new NeonPostgrestClient({
    dataApiUrl: NEON_DATA_API_URL,
    options: { global: { fetch, headers: { Authorization: `Bearer ${token}` } } },
  });

  const { data: profile, error: authError, status } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (authError) {
    const refused = status === 401 || status === 403 || /jwt/i.test(authError.message ?? "");
    return res.status(refused ? 401 : 502).json({ error: refused ? "unauthorized" : "query_failed" });
  }
  if (profile?.role !== "manager") return res.status(403).json({ error: "forbidden" });

  // RLS limits every count to projects this manager owns.
  const today = localToday();
  const count = (table) => db.from(table).select("*", { count: "exact", head: true });
  const results = await Promise.all([
    count("projects").eq("owner_id", userId),
    count("attendance").is("check_out_at", null),
    count("tasks").eq("due_date", today),
    count("tasks").eq("due_date", today).eq("status", "done"),
    count("tasks").lt("due_date", today).eq("status", "open"),
  ]);
  if (results.some((r) => r.error)) return res.status(502).json({ error: "query_failed" });
  const [projects, onSite, dueToday, doneToday, overdue] = results.map((r) => r.count ?? 0);
  res.json({ projects, onSite, dueToday, doneToday, overdue });
});

app.use((_req, res) => res.status(404).json({ error: "not_found" }));

app.listen(PORT, () => {
  console.log(`constructa-backend listening on port ${PORT}`);
});
