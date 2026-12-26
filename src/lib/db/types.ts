export type MemberRole = "owner" | "staff";

export interface FirmRow {
  id: string;
  name: string;
  retention_days: number;
  created_at: string;
  updated_at: string;
}

export interface MembershipRow {
  firm_id: string;
  user_id: string;
  role: MemberRole;
  display_name: string;
  created_at: string;
}

export interface StaffInviteDto {
  id: string;
  email: string;
  role: "staff";
  expiresAt: string;
  createdAt: string;
}

export interface StaffMemberDto {
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  joinedAt: string;
}

export interface FirmContext {
  userId: string;
  userEmail: string;
  userName: string;
  firmId: string;
  firmName: string;
  retentionDays: number;
  role: MemberRole;
}

export interface ClientDto {
  id: string;
  name: string;
  phone: string;
  notes: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateItemDto {
  id: string;
  labelEn: string;
  labelHi: string;
  hintEn: string;
  hintHi: string;
  required: boolean;
  sortOrder: number;
}

export interface TemplateDto {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  items: TemplateItemDto[];
}

export type RequestStatus = "pending" | "partial" | "submitted" | "completed";
export type RequestItemStatus = "pending" | "uploaded" | "approved" | "rejected";

export interface PublicUploadItemDto {
  id: string;
  labelEn: string;
  labelHi: string;
  hintEn: string;
  hintHi: string;
  required: boolean;
  sortOrder: number;
  status: RequestItemStatus;
  rejectReason: string | null;
  // Decision #6 & PRD §10: count only — NEVER filenames, S3 keys, or prior files.
  fileCount: number;
}

export interface PublicUploadRequestDto {
  firmName: string;
  retentionDays: number;
  title: string;
  dueDate: string | null;
  status: RequestStatus;
  expiresAt: string;
  items: PublicUploadItemDto[];
}
