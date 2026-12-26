import { NextResponse } from "next/server";
import {
  getVerifiedUser,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { bootstrapFirmSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const user = await getVerifiedUser(request);
  if (!user) {
    return jsonError(401, "UNAUTHORIZED", "Sign in required.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = bootstrapFirmSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid input."
    );
  }

  const adminDb = createServiceClient();
  const { data, error } = await adminDb.rpc("bootstrap_firm_for_user", {
    p_user_id: user.id,
    p_firm_name: parsed.data.firmName,
    p_display_name: parsed.data.displayName,
  });

  if (error) {
    if (error.message.includes("USER_ALREADY_IN_FIRM") || error.code === "23505") {
      return jsonError(
        409,
        "USER_ALREADY_IN_FIRM",
        "Your account already belongs to a firm."
      );
    }
    log.error("bootstrap_firm_failed", { code: error.code });
    return jsonError(500, "BOOTSTRAP_FAILED", "Could not create firm.");
  }

  const created = Array.isArray(data) ? data[0] : data;
  log.info("firm_created", { firmId: created?.firm_id });

  return NextResponse.json(
    {
      firm: {
        id: created?.firm_id,
        name: created?.firm_name,
        retentionDays: created?.retention_days,
        role: created?.role,
      },
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
