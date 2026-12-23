import "server-only";
import { Pool } from "pg";

// Railway runs a long-lived Node server, so node-postgres with a reused pool is the right driver.
// DATABASE_URL is the pooled (PgBouncer) connection string pulled by `neon deploy`.
const globalForPool = globalThis as unknown as { neonPool?: Pool };

export function getPool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (run `neon env pull`).");
  globalForPool.neonPool ??= new Pool({
    connectionString: process.env.DATABASE_URL.replace(/sslmode=(require|prefer|verify-ca)/, "sslmode=verify-full"),
    max: 5,
    idleTimeoutMillis: 30_000,
  });
  return globalForPool.neonPool;
}
