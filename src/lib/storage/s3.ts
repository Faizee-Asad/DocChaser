import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  detectMimeFromMagicBytes,
  extensionForMime,
  MAX_UPLOAD_BYTES,
  PRESIGNED_TTL_SECONDS,
  sanitizeOriginalFilename,
  type AllowedMimeType,
} from "@/lib/storage/file-validation";

export interface StorageConfig {
  bucketName: string;
  bucketRegion: string;
}

export function getStorageConfig(): StorageConfig {
  const bucketName = process.env.BUCKET_NAME?.trim() || "";
  const bucketRegion =
    process.env.BUCKET_REGION?.trim() ||
    process.env.AWS_REGION?.trim() ||
    "ap-south-1";

  if (!bucketName) {
    throw new Error(
      "Missing BUCKET_NAME. Connect an S3 bucket with `aws amplifygen3 integration connect s3` or set BUCKET_NAME locally."
    );
  }

  return { bucketName, bucketRegion };
}

let cachedS3: S3Client | null = null;
let cachedRegion = "";

/**
 * Uses the default AWS credential provider chain (Amplify Gen 3 IAM execution role +
 * session policy in deployed environments — zero static access keys).
 */
export function getS3Client(): { s3: S3Client; bucketName: string; bucketRegion: string } {
  const { bucketName, bucketRegion } = getStorageConfig();
  if (!cachedS3 || cachedRegion !== bucketRegion) {
    cachedS3 = new S3Client({ region: bucketRegion });
    cachedRegion = bucketRegion;
  }
  return { s3: cachedS3, bucketName, bucketRegion };
}

export function buildPendingObjectKey(uploadId: string, mime: AllowedMimeType): string {
  return `pending/${uploadId}.${extensionForMime(mime)}`;
}

export function buildFinalObjectKey(params: {
  firmId: string;
  requestId: string;
  requestItemId: string;
  fileId: string;
  mime: AllowedMimeType;
}): string {
  return `firms/${params.firmId}/requests/${params.requestId}/items/${params.requestItemId}/${params.fileId}.${extensionForMime(params.mime)}`;
}

/**
 * Generates a short-lived (5-minute) S3 presigned POST policy scoped strictly to one
 * `pending/` object key, exact Content-Type, and 1..10 MB byte range.
 */
export async function createPendingUploadPost(params: {
  key: string;
  contentType: AllowedMimeType;
  maxBytes?: number;
}) {
  const { s3, bucketName } = getS3Client();
  const maxBytes = Math.min(params.maxBytes ?? MAX_UPLOAD_BYTES, MAX_UPLOAD_BYTES);

  const presigned = await createPresignedPost(s3, {
    Bucket: bucketName,
    Key: params.key,
    Conditions: [
      ["content-length-range", 1, maxBytes],
      ["eq", "$Content-Type", params.contentType],
      ["eq", "$x-amz-server-side-encryption", "AES256"],
    ],
    Fields: {
      "Content-Type": params.contentType,
      "x-amz-server-side-encryption": "AES256",
    },
    Expires: PRESIGNED_TTL_SECONDS,
  });

  return {
    url: presigned.url,
    fields: presigned.fields,
    expiresInSeconds: PRESIGNED_TTL_SECONDS,
  };
}

/**
 * Verifies an uploaded object in `pending/` using HeadObject + Range GET magic-byte check.
 * Promotes valid objects to `finalKey` and deletes `tempKey`; invalid objects are deleted immediately.
 */
export async function verifyAndPromoteUpload(params: {
  tempKey: string;
  finalKey: string;
  expectedMime: AllowedMimeType;
}): Promise<
  | { ok: true; size: number; verifiedMime: AllowedMimeType }
  | { ok: false; reason: "MISSING" | "SIZE_INVALID" | "TYPE_INVALID" | "TYPE_MISMATCH" }
> {
  const { s3, bucketName } = getS3Client();

  let actualSize = 0;
  try {
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: bucketName, Key: params.tempKey })
    );
    actualSize = head.ContentLength ?? 0;
  } catch {
    return { ok: false, reason: "MISSING" };
  }

  if (actualSize < 1 || actualSize > MAX_UPLOAD_BYTES) {
    await deleteS3Object(params.tempKey).catch(() => {});
    return { ok: false, reason: "SIZE_INVALID" };
  }

  const headerObj = await s3.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: params.tempKey,
      Range: "bytes=0-31",
    })
  );
  const headerBytes = headerObj.Body
    ? await headerObj.Body.transformToByteArray()
    : new Uint8Array();
  const detected = detectMimeFromMagicBytes(headerBytes);

  if (!detected) {
    await deleteS3Object(params.tempKey).catch(() => {});
    return { ok: false, reason: "TYPE_INVALID" };
  }

  if (detected !== params.expectedMime) {
    await deleteS3Object(params.tempKey).catch(() => {});
    return { ok: false, reason: "TYPE_MISMATCH" };
  }

  // Copy into final private key with verified Content-Type & SSE-S3.
  const encodedSource = `${bucketName}/${encodeURIComponent(params.tempKey).replace(/%2F/g, "/")}`;
  await s3.send(
    new CopyObjectCommand({
      Bucket: bucketName,
      Key: params.finalKey,
      CopySource: encodedSource,
      ContentType: detected,
      MetadataDirective: "REPLACE",
      ServerSideEncryption: "AES256",
    })
  );

  await deleteS3Object(params.tempKey).catch(() => {});

  return { ok: true, size: actualSize, verifiedMime: detected };
}

export async function createPresignedDownloadUrl(params: {
  key: string;
  originalName: string;
  mime: AllowedMimeType;
  disposition: "inline" | "attachment";
}): Promise<string> {
  const { s3, bucketName } = getS3Client();
  const safeName = sanitizeOriginalFilename(params.originalName);
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: params.key,
    ResponseContentType: params.mime,
    ResponseContentDisposition: `${params.disposition}; filename="${safeName}"`,
  });
  return getSignedUrl(s3, command, { expiresIn: PRESIGNED_TTL_SECONDS });
}

export async function deleteS3Object(key: string): Promise<void> {
  const { s3, bucketName } = getS3Client();
  await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
}
