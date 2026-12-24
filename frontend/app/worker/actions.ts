"use server";

import { apiSession } from "@/lib/apiAuth";
import { parseRpcError } from "@/lib/rpcErrors";

export type ShiftResult = { error: null } | { error: string; detail?: string };

async function call(fn: "check_in" | "check_out", args: Record<string, unknown>): Promise<ShiftResult> {
  const session = await apiSession("worker");
  if (!session.ok) return { error: session.error };
  const { error } = await session.db.rpc(fn, args);
  if (!error) return { error: null };
  const { code, detail } = parseRpcError(error.message);
  return { error: code, detail };
}

/** The database measures the distance and decides (check_in). */
export async function checkIn(projectId: string, lat: number, lng: number) {
  return call("check_in", { p_project: projectId, p_lat: lat, p_lng: lng });
}

export async function checkOut() {
  return call("check_out", {});
}
