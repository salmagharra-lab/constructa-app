import { MAX_PHOTO_BYTES, PHOTO_TYPES, getPhoto, putPhoto } from "@/lib/neon/photos";
import { apiSession } from "@/lib/apiAuth";
import { parseRpcError } from "@/lib/rpcErrors";
import type { Role, Task } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fail = (status: number, error: string) => Response.json({ error }, { status });

/** The task, only if Row Level Security lets the signed-in user see it. */
async function visibleTask(id: string, ...roles: Role[]) {
  // Who is asking comes first: an unauthorized caller learns nothing about task ids.
  const session = await apiSession(...roles);
  if (!session.ok) return { error: fail(session.status, session.error) };
  if (!UUID.test(id)) return { error: fail(404, "task_not_found") };
  const { data: task, error } = await session.db.from("tasks").select("*").eq("id", id).maybeSingle<Task>();
  if (error) return { error: fail(502, "generic") };
  if (!task) return { error: fail(404, "task_not_found") };
  return { task, db: session.db };
}

export async function GET(_request: Request, { params }: Ctx) {
  const found = await visibleTask((await params).id, "manager", "worker");
  if (found.error) return found.error;
  if (!found.task.photo_path) return fail(404, "no_photo");
  try {
    const photo = await getPhoto(found.task.photo_path);
    if (!photo) return fail(404, "no_photo");
    return new Response(photo.stream, {
      headers: {
        "content-type": PHOTO_TYPES[photo.type] ? photo.type : "application/octet-stream",
        "x-content-type-options": "nosniff",
        "cache-control": "private, max-age=3600",
      },
    });
  } catch {
    return fail(502, "generic");
  }
}

/** Body = the photo. Stores it and closes the task. Sending it again after a success is harmless. */
export async function POST(request: Request, { params }: Ctx) {
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const ext = PHOTO_TYPES[type];
  if (!ext) return fail(415, "photo_required");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return fail(413, "photo_too_large");

  const found = await visibleTask((await params).id, "worker");
  if (found.error) return found.error;
  const { task, db } = found;
  if (task.status === "done") return Response.json({ ok: true });

  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength === 0) return fail(400, "photo_required");
  if (body.byteLength > MAX_PHOTO_BYTES) return fail(413, "photo_too_large");

  const path = `${task.project_id}/${task.id}/${crypto.randomUUID()}.${ext}`;
  try {
    await putPhoto(path, body, type);
  } catch {
    return fail(502, "upload_failed");
  }
  // The database makes the decision (assignment, photo path): see complete_task.
  const { error } = await db.rpc("complete_task", { p_task: task.id, p_photo_path: path });
  if (error) {
    const { code } = parseRpcError(error.message);
    return fail(code === "task_not_found" ? 404 : 502, code);
  }
  return Response.json({ ok: true });
}
