"use client";

import { useEffect, useState } from "react";
import { listPending, OUTBOX_EVENT, type PendingCompletion } from "@/lib/outbox";

/** Task closings saved on this device and still waiting to be sent. */
export function usePending(): PendingCompletion[] {
  const [items, setItems] = useState<PendingCompletion[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => void listPending().then((list) => alive && setItems(list));
    load();
    window.addEventListener(OUTBOX_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_EVENT, load);
    };
  }, []);
  return items;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
