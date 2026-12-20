import "server-only";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Neon Object Storage is S3-compatible (path-style, SigV4). The AWS_* env vars are the standard ones
// written by `neon deploy`; the bucket is declared in neon.ts.
export const NEON_BUCKET = "uploads";

let client: S3Client | undefined;
function s3() {
  client ??= new S3Client({ forcePathStyle: true }); // endpoint, region, credentials come from AWS_* env
  return client;
}

export const presignPut = (key: string, contentType: string) =>
  getSignedUrl(s3(), new PutObjectCommand({ Bucket: NEON_BUCKET, Key: key, ContentType: contentType }), {
    expiresIn: 300,
  });

export const presignGet = (key: string) =>
  getSignedUrl(s3(), new GetObjectCommand({ Bucket: NEON_BUCKET, Key: key }), { expiresIn: 300 });
