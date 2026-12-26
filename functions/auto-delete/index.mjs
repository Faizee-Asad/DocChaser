import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { createClient } from "@aws-amplifygen3/backend-client-js";

const BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

/**
 * Daily retention auto-delete handler (PRD F13, Decision #5 & #6).
 *
 * Purges S3 objects where:
 *   - completed request: completed_at <= now() - firm.retention_days
 *   - incomplete request: expires_at  <= now() - firm.retention_days
 *
 * Keeps request and audit_log rows intact; sets files.deleted_at & files.purged_at.
 * Never logs S3 keys, filenames, tokens, or PII — counts only.
 */
export async function handler() {
  const backendUrl = process.env.AMPLIFY_BACKEND_URL;
  const bucketName = process.env.BUCKET_NAME;
  const bucketRegion = process.env.BUCKET_REGION || process.env.AWS_REGION || "ap-south-1";

  if (!backendUrl || !bucketName) {
    throw new Error("Missing AMPLIFY_BACKEND_URL or BUCKET_NAME.");
  }

  const db = createClient(backendUrl, {
    awsCredentialsProvider: fromNodeProviderChain(),
  });
  const s3 = new S3Client({ region: bucketRegion });

  let totalPurged = 0;
  let totalErrors = 0;

  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
    const { data, error } = await db.rpc("list_files_due_for_purge", {
      p_batch_limit: BATCH_SIZE,
    });
    if (error) {
      console.error(JSON.stringify({ event: "purge_query_failed", code: error.code }));
      throw new Error(`list_files_due_for_purge failed: ${error.code}`);
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) break;

    const deletedIds = [];
    for (const row of rows) {
      try {
        await s3.send(
          new DeleteObjectCommand({
            Bucket: bucketName,
            Key: row.s3_key,
          })
        );
        deletedIds.push(row.file_id);
      } catch (err) {
        if (err && (err.name === "NoSuchKey" || err.$metadata?.httpStatusCode === 404)) {
          deletedIds.push(row.file_id);
        } else {
          totalErrors += 1;
          console.error(
            JSON.stringify({
              event: "s3_delete_failed",
              name: err instanceof Error ? err.name : "Unknown",
            })
          );
        }
      }
    }

    if (deletedIds.length > 0) {
      const markRes = await db.rpc("mark_files_purged", {
        p_file_ids: deletedIds,
        p_actor: "system:auto-delete",
      });
      if (markRes.error) {
        console.error(
          JSON.stringify({ event: "mark_purged_failed", code: markRes.error.code })
        );
        throw new Error(`mark_files_purged failed: ${markRes.error.code}`);
      }
      totalPurged += Number(markRes.data ?? deletedIds.length);
    }

    if (rows.length < BATCH_SIZE) break;
  }

  console.info(
    JSON.stringify({
      event: "auto_delete_complete",
      purgedCount: totalPurged,
      errorCount: totalErrors,
    })
  );

  return { purgedCount: totalPurged, errorCount: totalErrors };
}
