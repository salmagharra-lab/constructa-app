import "server-only";
import { createRealtime } from "@neon/realtime/server";

// Sealing happens only in trusted server code; clients get an opaque sealed query.
let rt: ReturnType<typeof createRealtime> | undefined;
export function getRealtime() {
  if (!process.env.NEON_REALTIME_SECRET) throw new Error("NEON_REALTIME_SECRET is not set (run `neon env pull`).");
  rt ??= createRealtime({ secret: process.env.NEON_REALTIME_SECRET, db: "neondb" });
  return rt;
}
