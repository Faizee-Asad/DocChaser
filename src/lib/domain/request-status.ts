export type RequestStatus = "pending" | "partial" | "submitted" | "completed";
export type RequestItemStatus = "pending" | "uploaded" | "approved" | "rejected";

/**
 * Computes PRD §6 request status from its items:
 *   - completed: all required items approved
 *   - submitted: all required items uploaded or approved (none missing/rejected)
 *   - pending:   nothing uploaded or approved across the request
 *   - partial:   some items uploaded/approved, or any required item rejected
 *
 * Mirrors public.recompute_request_status() in PostgreSQL migrations.
 */
export function computeRequestStatus(
  items: ReadonlyArray<{ required: boolean; status: RequestItemStatus }>
): RequestStatus {
  const requiredItems = items.filter((i) => i.required);
  const anyActivity = items.some(
    (i) => i.status === "uploaded" || i.status === "approved" || i.status === "rejected"
  );

  if (requiredItems.length > 0) {
    if (requiredItems.every((i) => i.status === "approved")) {
      return "completed";
    }
    if (
      requiredItems.every(
        (i) => i.status === "uploaded" || i.status === "approved"
      )
    ) {
      return "submitted";
    }
  }

  return anyActivity ? "partial" : "pending";
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in India Standard Time (Asia/Kolkata).
 */
export function getTodayIST(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

/**
 * Decision #6: overdue = due_date is strictly before today (IST) and not completed.
 */
export function isRequestOverdue(
  dueDate: string | null,
  status: RequestStatus,
  now: Date = new Date()
): boolean {
  if (!dueDate || status === "completed") return false;
  return dueDate < getTodayIST(now);
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) return "No due date";
  const parts = dueDate.split("-");
  if (parts.length !== 3) return dueDate;
  const date = new Date(
    Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  );
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
