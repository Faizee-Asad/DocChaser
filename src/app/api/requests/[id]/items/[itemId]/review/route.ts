import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { uuidParamSchema } from "@/lib/validation/auth";
import { reviewItemSchema } from "@/lib/validation/m5";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const auth = await getFirmContext(request);
  if (auth.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id, itemId } = await context.params;
  if (
    !uuidParamSchema.safeParse(id).success ||
    !uuidParamSchema.safeParse(itemId).success
  ) {
    return jsonError(400, "INVALID_ID", "Invalid request or item identifier.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = reviewItemSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid review decision."
    );
  }

  const adminDb = createServiceClient();
  const { data, error } = await adminDb.rpc("review_request_item", {
    p_firm_id: auth.context.firmId,
    p_request_id: id,
    p_item_id: itemId,
    p_actor_user_id: auth.context.userId,
    p_decision: parsed.data.decision,
    p_reject_reason: parsed.data.decision === "rejected" ? parsed.data.reason ?? null : null,
  });

  if (error) {
    if (error.message.includes("ITEM_NOT_FOUND") || error.code === "P0002") {
      return jsonError(404, "NOT_FOUND", "Checklist item not found.");
    }
    log.error("review_item_failed", {
      firmId: auth.context.firmId,
      code: error.code,
    });
    return jsonError(500, "REVIEW_FAILED", "Could not save review decision.");
  }

  const updated = Array.isArray(data) ? data[0] : data;
  log.info("item_reviewed", {
    firmId: auth.context.firmId,
    decision: parsed.data.decision,
  });

  return NextResponse.json(
    {
      itemStatus: updated?.item_status,
      rejectReason: updated?.reject_reason ?? null,
      requestStatus: updated?.request_status,
      completedAt: updated?.completed_at ?? null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
