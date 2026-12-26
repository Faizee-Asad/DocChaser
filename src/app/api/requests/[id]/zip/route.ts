import { PassThrough, Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { ZipArchive } from "archiver";
import { NextResponse } from "next/server";
import { getFirmContext, jsonError } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { getS3Client } from "@/lib/storage/s3";
import {
  buildUniqueZipEntryPath,
  sanitizeZipSegment,
} from "@/lib/storage/zip-names";
import { uuidParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

const MAX_ZIP_FILES = 100;
const MAX_ZIP_TOTAL_BYTES = 250 * 1024 * 1024; // 250 MB safety cap for 60s SSR timeout

/**
 * Streams a ZIP archive of all active files in one request directly from S3
 * to the logged-in firm user (PRD F12). Never buffers the whole ZIP in memory.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getFirmContext(request);
  if (auth.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id } = await context.params;
  if (!uuidParamSchema.safeParse(id).success) {
    return jsonError(400, "INVALID_ID", "Invalid request identifier.");
  }

  const adminDb = createServiceClient();
  const { data: reqRow } = await adminDb
    .from("requests")
    .select("id, title")
    .eq("id", id)
    .eq("firm_id", auth.context.firmId)
    .maybeSingle();

  if (!reqRow) {
    return jsonError(404, "NOT_FOUND", "Request not found.");
  }

  const [itemsRes, filesRes] = await Promise.all([
    adminDb
      .from("request_items")
      .select("id, label_en")
      .eq("request_id", reqRow.id)
      .eq("firm_id", auth.context.firmId)
      .order("sort_order", { ascending: true }),
    adminDb
      .from("files")
      .select("id, request_item_id, s3_key, original_name, size")
      .eq("firm_id", auth.context.firmId)
      .is("deleted_at", null)
      .order("uploaded_at", { ascending: true }),
  ]);

  const itemLabels = new Map(
    (itemsRes.data ?? []).map((i) => [i.id as string, i.label_en as string])
  );

  const requestFiles = (filesRes.data ?? []).filter((f) =>
    itemLabels.has(f.request_item_id as string)
  );

  if (requestFiles.length === 0) {
    return jsonError(404, "NO_FILES", "No files available to download.");
  }

  if (requestFiles.length > MAX_ZIP_FILES) {
    return jsonError(
      413,
      "ZIP_TOO_MANY_FILES",
      `Too many files (${requestFiles.length}) for a single ZIP download. Download files individually.`
    );
  }

  const totalBytes = requestFiles.reduce((sum, f) => sum + Number(f.size ?? 0), 0);
  if (totalBytes > MAX_ZIP_TOTAL_BYTES) {
    return jsonError(
      413,
      "ZIP_TOO_LARGE",
      "Total file size exceeds 250 MB ZIP streaming limit. Download files individually."
    );
  }

  await adminDb.from("audit_log").insert({
    firm_id: auth.context.firmId,
    actor: auth.context.userId,
    action: "request.zip_downloaded",
    target_id: reqRow.id as string,
    metadata: { file_count: requestFiles.length },
  });

  const { s3, bucketName } = getS3Client();
  // STORE mode: PDF/JPG/PNG are already compressed, so streaming is fast inside 60s SSR timeout.
  const archive = new ZipArchive({ store: true });
  const passThrough = new PassThrough();

  archive.on("error", (err) => {
    log.error("zip_archive_error", {
      firmId: auth.context.firmId,
      name: err.name,
    });
    passThrough.destroy(err);
  });

  archive.pipe(passThrough);

  const usedPaths = new Set<string>();
  void (async () => {
    try {
      for (const file of requestFiles) {
        const label = itemLabels.get(file.request_item_id as string) ?? "document";
        const entryName = buildUniqueZipEntryPath(
          usedPaths,
          label,
          file.original_name as string
        );
        const obj = await s3.send(
          new GetObjectCommand({
            Bucket: bucketName,
            Key: file.s3_key as string,
          })
        );
        if (obj.Body) {
          const nodeStream =
            obj.Body instanceof Readable
              ? obj.Body
              : Readable.fromWeb(
                  obj.Body.transformToWebStream() as import("node:stream/web").ReadableStream<Uint8Array>
                );
          archive.append(nodeStream, { name: entryName });
        }
      }
      await archive.finalize();
    } catch (err) {
      log.error("zip_stream_failed", {
        firmId: auth.context.firmId,
        name: err instanceof Error ? err.name : "Unknown",
      });
      archive.destroy();
      passThrough.destroy(err instanceof Error ? err : new Error("ZIP stream failed"));
    }
  })();

  const zipFileName = `docchaser-${sanitizeZipSegment(reqRow.title as string, "request")}.zip`;
  const webStream = Readable.toWeb(passThrough) as ReadableStream<Uint8Array>;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${zipFileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
