"use client";

/**
 * Task closings (photo + ✓) are first saved on the device, then sent. If reception drops, the
 * item stays here with a "pending sync" badge and is sent again (automatically when the phone is
 * back online, or with the retry button). Closing a closed task does nothing, so a repeated send is safe.
 * Check-in/out are NOT queued: the server records the time of the request, so a late send would
 * give wrong hours.
 */
export type PendingCompletion = {
  taskId: string;
  projectId: string;
  photo: Blob;
  savedAt: number;
};

export type SendResult = { ok: true } | { ok: false; permanent: boolean };

const DB_NAME = "constructa-outbox";
const STORE = "completions";
export const OUTBOX_EVENT = "constructa-outbox-change";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no_indexeddb"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "taskId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OUTBOX_EVENT));
}

export async function listPending(): Promise<PendingCompletion[]> {
  try {
    return await run("readonly", (s) => s.getAll() as IDBRequest<PendingCompletion[]>);
  } catch {
    return [];
  }
}

export async function getPending(taskId: string): Promise<PendingCompletion | null> {
  try {
    return (await run("readonly", (s) => s.get(taskId) as IDBRequest<PendingCompletion | undefined>)) ?? null;
  } catch {
    return null;
  }
}

export async function savePending(item: PendingCompletion): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(item));
  } catch {
    // Storage blocked (private mode): the send still works, it just can't survive a closed tab.
  }
  notify();
}

export async function removePending(taskId: string): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(taskId));
  } catch {
    // ignore
  }
  notify();
}

const inflight = new Map<string, Promise<SendResult>>();

/** Send the photo and close the task, in one request. Concurrent calls for one task share a single send. */
export function sendCompletion(item: PendingCompletion): Promise<SendResult> {
  const running = inflight.get(item.taskId);
  if (running) return running;
  const job = doSend(item).finally(() => inflight.delete(item.taskId));
  inflight.set(item.taskId, job);
  return job;
}

async function doSend(item: PendingCompletion): Promise<SendResult> {
  try {
    const res = await fetch(`/api/tasks/${item.taskId}/photo`, {
      method: "POST",
      headers: { "content-type": item.photo.type || "image/jpeg" },
      body: item.photo,
    });
    // 404: the task was removed or is no longer visible to this worker, so a retry never succeeds.
    if (!res.ok) return { ok: false, permanent: res.status === 404 };
    await removePending(item.taskId);
    return { ok: true };
  } catch {
    return { ok: false, permanent: false };
  }
}

/** Send everything that is waiting. Items that can never succeed are dropped. */
export async function syncPending(): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const item of await listPending()) {
    const res = await sendCompletion(item);
    if (res.ok) sent++;
    else if (res.permanent) await removePending(item.taskId);
    else failed++;
  }
  return { sent, failed };
}
