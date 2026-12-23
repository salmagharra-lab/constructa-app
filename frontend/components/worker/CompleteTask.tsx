"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { getPending, savePending, sendCompletion, type PendingCompletion } from "@/lib/outbox";
import { useOnline } from "./usePending";

/** Shrink big phone photos before upload — important on weak site reception. */
async function compress(file: Blob, maxSide = 1600, quality = 0.8): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    return blob ?? file;
  } catch {
    return file;
  }
}

/**
 * Closing a task: ✓ → camera → "confirm and send" or "retake" → closed at once (no manager approval).
 * The photo is saved on the device first, so a failed upload keeps it ("pending sync") and can be retried.
 */
export default function CompleteTask({ taskId, projectId }: { taskId: string; projectId: string }) {
  const t = useTranslations("task");
  const tc = useTranslations("common");
  const router = useRouter();
  const online = useOnline();
  const inputRef = useRef<HTMLInputElement>(null);
  const item = useRef<PendingCompletion | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saved, setSaved] = useState(false); // this photo is stored on the device, waiting to be sent
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A closing saved earlier (reception dropped, page reopened) comes back as "pending sync".
  useEffect(() => {
    let alive = true;
    void getPending(taskId).then((p) => {
      if (!alive || !p) return;
      item.current = p;
      setPhoto(p.photo);
      setSaved(true);
    });
    return () => {
      alive = false;
    };
  }, [taskId]);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function openCamera() {
    setError(null);
    inputRef.current?.click();
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    item.current = null; // a new photo replaces whatever was saved
    setPhoto(picked);
    setSaved(false);
  }

  async function send() {
    if (!photo) {
      setError(t("photoRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!item.current) {
        const blob = await compress(photo);
        item.current = { taskId, projectId, photo: blob, savedAt: Date.now() };
        await savePending(item.current);
        setSaved(true);
      }
      const res = await sendCompletion(item.current);
      if (res.ok) router.refresh();
      else setError(res.permanent ? t("notFound") : t("uploadFailed"));
    } catch {
      setError(t("uploadFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onPick}
        aria-label={t("takePhoto")}
      />

      {!preview ? (
        <>
          <button onClick={openCamera} className="btn-primary btn-huge">
            <Icon name="photo_camera" className="size-8" />
            {t("markDone")}
          </button>
          <p className="text-center text-base font-medium text-stone-800">{t("photoRequired")}</p>
        </>
      ) : (
        <div className={`card space-y-4 border-2 ${saved ? "border-amber-600 bg-amber-50" : "border-stone-200"}`}>
          {saved && (
            <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-stone-900">
              <span className="rounded-full bg-amber-600 px-3 py-1 text-sm font-bold text-white">{t("pendingSync")}</span>
              {t("savedLocally")}
            </p>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt={t("takePhoto")} className="max-h-[50vh] w-full rounded-xl object-contain" />
          <button onClick={send} disabled={busy} className="btn-go btn-huge">
            <Icon name={saved ? "restart_alt" : "task_alt"} className="size-8" />
            {busy ? t("uploading") : saved ? tc("retry") : t("confirmSend")}
          </button>
          <button onClick={openCamera} disabled={busy} className="btn-ghost min-h-14 w-full text-lg">
            <Icon name="restart_alt" />
            {t("retake")}
          </button>
          {!online && <p className="text-center text-base font-medium text-stone-800">{t("offlineKeep")}</p>}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 p-3 text-base font-semibold text-red-900">
          {error}
        </p>
      )}

      <p className="flex items-start gap-3 rounded-xl bg-tint-3 p-4 text-sm font-medium leading-6">
        <Icon name="info" className="size-6 text-accent-strong" />
        {t("disclaimer")}
      </p>
    </section>
  );
}
