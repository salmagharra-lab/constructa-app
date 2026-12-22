import "server-only";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

// Task photos live in a private Neon Object Storage bucket (S3-compatible). Endpoint, region and
// credentials come from the standard AWS_* variables. Only the server reads or writes the bucket;
// callers must first check, through the user's own Data API client, that the task is visible to them.
const BUCKET = "task-photos";
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

let client: S3Client | undefined;
const s3 = () => (client ??= new S3Client({ forcePathStyle: true }));

export async function putPhoto(key: string, body: Uint8Array, contentType: string) {
  await s3().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }));
}

export async function getPhoto(key: string) {
  const res = await s3().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  return res.Body ? { stream: res.Body.transformToWebStream(), type: res.ContentType ?? "image/jpeg" } : null;
}

/** Same-origin address of a finished task's photo. */
export const photoUrl = (taskId: string) => `/api/tasks/${taskId}/photo`;
