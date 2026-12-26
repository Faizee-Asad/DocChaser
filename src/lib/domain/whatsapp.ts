import { formatDueDate } from "@/lib/domain/request-status";

function digitsForWaMe(e164Phone: string): string {
  return e164Phone.replace(/\D/g, "");
}

export function buildSendRequestWhatsAppUrl(params: {
  clientPhone: string;
  clientName: string;
  firmName: string;
  title: string;
  dueDate: string | null;
  uploadUrl: string;
  requiredCount: number;
}): string {
  const dueLine = params.dueDate ? `\nDue date: ${formatDueDate(params.dueDate)}` : "";
  const message =
    `Namaste ${params.clientName},\n\n` +
    `${params.firmName} has requested ${params.requiredCount} document(s) for "${params.title}".${dueLine}\n\n` +
    `Please upload securely here (no login needed, English / हिंदी):\n${params.uploadUrl}\n\n` +
    `Note: Do not share passwords or full Aadhaar if not needed (masked copy preferred).`;

  return `https://wa.me/${digitsForWaMe(params.clientPhone)}?text=${encodeURIComponent(message)}`;
}

export function buildReminderWhatsAppUrl(params: {
  clientPhone: string;
  clientName: string;
  firmName: string;
  title: string;
  dueDate: string | null;
  uploadUrl: string;
  pendingLabels: string[];
}): string {
  const dueLine = params.dueDate ? `\nDue date: ${formatDueDate(params.dueDate)}` : "";
  const list = params.pendingLabels.map((label) => `- ${label}`).join("\n");
  const message =
    `Namaste ${params.clientName},\n\n` +
    `Gentle reminder from ${params.firmName} for "${params.title}".${dueLine}\n\n` +
    `Pending documents:\n${list}\n\n` +
    `Please use this updated secure link (the old link has expired for security):\n${params.uploadUrl}`;

  return `https://wa.me/${digitsForWaMe(params.clientPhone)}?text=${encodeURIComponent(message)}`;
}
