import { defineConfig } from "@neon/config/v1";

// Services every Neon branch should have. Apply with `neon deploy` (from frontend/); it also writes the
// branch's env vars to .env.local. Declared to match what the app uses: Neon Auth, the Data API,
// the private "task-photos" bucket, and Realtime for the manager dashboard.
export default defineConfig({
  preview: {
    realtime: true,
  },
  auth: true,
  dataApi: true,
  buckets: {
    "task-photos": { access: "private" },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire. Run `neon checkout <name> --create` to use it.
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
