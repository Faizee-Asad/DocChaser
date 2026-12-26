"use client";

import { useCallback, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import type { PublicUploadItemDto, PublicUploadRequestDto } from "@/lib/db/types";
import { formatDueDate } from "@/lib/domain/request-status";
import { UPLOAD_COPY, type UploadLang } from "@/lib/i18n/upload";

const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_BYTES = 10 * 1024 * 1024;

interface UploadJob {
  itemId: string;
  file: File;
  progress: number;
  state: "uploading" | "verifying" | "error";
  error?: string;
}

interface ClientUploadClientProps {
  token: string;
  initialData: PublicUploadRequestDto;
}

function uploadViaXhr(
  url: string,
  fields: Record<string, string>,
  file: File,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      formData.append(k, v);
    }
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`S3 upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(formData);
  });
}

export function ClientUploadClient({
  token,
  initialData,
}: ClientUploadClientProps) {
  const [data, setData] = useState<PublicUploadRequestDto>(initialData);
  const [lang, setLang] = useState<UploadLang>("en");
  const [consentGiven, setConsentGiven] = useState(false);
  const [jobsByItem, setJobsByItem] = useState<Record<string, UploadJob>>({});
  const [noticeByItem, setNoticeByItem] = useState<Record<string, string>>({});
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const copy = UPLOAD_COPY[lang];

  const refreshStatus = useCallback(async () => {
    const res = await fetch(`/api/upload/${encodeURIComponent(token)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const fresh = (await res.json()) as PublicUploadRequestDto;
      setData(fresh);
    }
  }, [token]);

  const runUpload = useCallback(
    async (itemId: string, file: File) => {
      if (!ALLOWED_TYPES.has(file.type)) {
        setJobsByItem((prev) => ({
          ...prev,
          [itemId]: {
            itemId,
            file,
            progress: 0,
            state: "error",
            error: copy.invalidTypeError,
          },
        }));
        return;
      }
      if (file.size < 1 || file.size > MAX_BYTES) {
        setJobsByItem((prev) => ({
          ...prev,
          [itemId]: {
            itemId,
            file,
            progress: 0,
            state: "error",
            error: copy.tooLargeError,
          },
        }));
        return;
      }

      setNoticeByItem((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      setJobsByItem((prev) => ({
        ...prev,
        [itemId]: { itemId, file, progress: 0, state: "uploading" },
      }));

      try {
        const presignRes = await fetch(
          `/api/upload/${encodeURIComponent(token)}/presign`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              requestItemId: itemId,
              fileName: file.name,
              contentType: file.type,
              size: file.size,
            }),
          }
        );
        const presignBody = await presignRes.json().catch(() => null);
        if (!presignRes.ok || !presignBody?.url) {
          throw new Error(presignBody?.error?.message || copy.genericUploadError);
        }

        await uploadViaXhr(
          presignBody.url as string,
          presignBody.fields as Record<string, string>,
          file,
          (percent) => {
            setJobsByItem((prev) => {
              const current = prev[itemId];
              if (!current) return prev;
              return {
                ...prev,
                [itemId]: { ...current, progress: percent },
              };
            });
          }
        );

        setJobsByItem((prev) => {
          const current = prev[itemId];
          if (!current) return prev;
          return {
            ...prev,
            [itemId]: { ...current, progress: 100, state: "verifying" },
          };
        });

        const confirmRes = await fetch(
          `/api/upload/${encodeURIComponent(token)}/confirm`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pendingUploadId: presignBody.pendingUploadId as string,
            }),
          }
        );
        const confirmBody = await confirmRes.json().catch(() => null);
        if (!confirmRes.ok) {
          throw new Error(confirmBody?.error?.message || copy.genericUploadError);
        }

        setJobsByItem((prev) => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
        setNoticeByItem((prev) => ({
          ...prev,
          [itemId]: copy.uploadSuccess,
        }));
        await refreshStatus();
      } catch (err) {
        setJobsByItem((prev) => ({
          ...prev,
          [itemId]: {
            itemId,
            file,
            progress: 0,
            state: "error",
            error:
              err instanceof Error && err.message
                ? err.message
                : copy.genericUploadError,
          },
        }));
      }
    },
    [copy.genericUploadError, copy.invalidTypeError, copy.tooLargeError, copy.uploadSuccess, refreshStatus, token]
  );

  async function handleFilesSelected(
    itemId: string,
    fileList: FileList | null
  ) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    // Reset input so re-selecting the same file triggers onChange.
    const input = fileInputsRef.current[itemId];
    if (input) input.value = "";

    for (const file of files) {
      await runUpload(itemId, file);
    }
  }

  function statusMeta(item: PublicUploadItemDto) {
    switch (item.status) {
      case "approved":
        return { label: copy.statusApproved, cls: "bg-emerald-100 text-emerald-900" };
      case "uploaded":
        return { label: copy.statusUploaded, cls: "bg-blue-100 text-blue-900" };
      case "rejected":
        return { label: copy.statusRejected, cls: "bg-red-100 text-red-900" };
      default:
        return { label: copy.statusPending, cls: "bg-slate-100 text-slate-700" };
    }
  }

  const allDone = data.status === "submitted" || data.status === "completed";

  return (
    <main className="mx-auto min-h-screen w-full max-w-lg px-4 py-6 pb-12">
      {/* Header + EN/HI toggle */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand)]">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{data.firmName}</span>
          </div>
          <h1 className="mt-1 text-xl font-semibold leading-snug text-[var(--ink)]">
            {data.title}
          </h1>
          {data.dueDate ? (
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {copy.duePrefix} {formatDueDate(data.dueDate)}
            </p>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="Language"
          className="inline-flex shrink-0 rounded-lg border border-[var(--border)] bg-white p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => setLang("en")}
            className={`rounded-md px-2 py-1 font-medium transition ${
              lang === "en"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--ink-muted)]"
            }`}
          >
            {copy.langToggleEn}
          </button>
          <button
            type="button"
            onClick={() => setLang("hi")}
            className={`rounded-md px-2 py-1 font-medium transition ${
              lang === "hi"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--ink-muted)]"
            }`}
          >
            {copy.langToggleHi}
          </button>
        </div>
      </header>

      {/* Confirmation banner */}
      {allDone ? (
        <section
          role="status"
          className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
        >
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-emerald-950">
              {copy.allDoneHeading}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">
              {copy.allDoneBody}
            </p>
          </div>
        </section>
      ) : null}

      {/* Consent notice (PRD §10) */}
      <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-[var(--ink)]">
          {copy.consentHeading}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          {copy.consentBody(data.firmName, data.retentionDays)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-amber-900">
          {copy.consentAadhaarNote}
        </p>

        <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs font-medium text-[var(--ink)]">
          <input
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand)]"
          />
          <span>{copy.consentAccept}</span>
        </label>
      </section>

      <p className="mt-4 text-center text-[11px] text-[var(--ink-muted)]">
        {copy.allowedTypesHint}
      </p>

      {/* Checklist items */}
      <section className="mt-3 space-y-3">
        {data.items.map((item) => {
          const meta = statusMeta(item);
          const job = jobsByItem[item.id];
          const notice = noticeByItem[item.id];
          const label = lang === "hi" ? item.labelHi : item.labelEn;
          const hint = lang === "hi" ? item.hintHi : item.hintEn;
          const buttonLabel =
            item.status === "rejected"
              ? copy.reuploadButton
              : item.fileCount > 0
                ? copy.uploadMoreButton
                : copy.uploadButton;

          return (
            <article
              key={item.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-[var(--ink)]">
                    {label}
                  </h3>
                  {hint ? (
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {hint}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    item.required
                      ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "bg-[var(--surface)] text-[var(--ink-muted)]"
                  }`}
                >
                  {item.required ? copy.requiredBadge : copy.optionalBadge}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                <span className={`rounded-full px-2.5 py-0.5 font-medium ${meta.cls}`}>
                  {meta.label}
                </span>
                {item.fileCount > 0 ? (
                  <span className="text-[var(--ink-muted)]">
                    {copy.filesUploaded(item.fileCount)}
                  </span>
                ) : null}
              </div>

              {item.status === "rejected" && item.rejectReason ? (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <p>
                    <span className="font-semibold">
                      {copy.rejectionReasonLabel}{" "}
                    </span>
                    {item.rejectReason}
                  </p>
                </div>
              ) : null}

              {/* Upload progress / retry */}
              {job && (job.state === "uploading" || job.state === "verifying") ? (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                    <span>{copy.uploadingLabel}</span>
                    <span>{job.progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                    <div
                      className="h-full rounded-full bg-[var(--brand)] transition-all"
                      style={{ width: `${job.progress}%` }}
                    />
                  </div>
                </div>
              ) : null}

              {job?.state === "error" ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                  <span className="flex-1">{job.error}</span>
                  <button
                    type="button"
                    onClick={() => void runUpload(item.id, job.file)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 font-medium text-red-800 border border-red-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {copy.retryButton}
                  </button>
                </div>
              ) : null}

              {notice ? (
                <p
                  role="status"
                  className="mt-2.5 text-xs font-medium text-emerald-800"
                >
                  {notice}
                </p>
              ) : null}

              <input
                ref={(el) => {
                  fileInputsRef.current[item.id] = el;
                }}
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png"
                className="sr-only"
                onChange={(e) => void handleFilesSelected(item.id, e.target.files)}
              />

              <button
                type="button"
                disabled={
                  !consentGiven ||
                  job?.state === "uploading" ||
                  job?.state === "verifying"
                }
                onClick={() => fileInputsRef.current[item.id]?.click()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--brand)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--brand)] transition hover:bg-[var(--brand-soft)] disabled:cursor-not-allowed disabled:border-[var(--border)] disabled:text-[var(--ink-muted)]"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                {buttonLabel}
              </button>
            </article>
          );
        })}
      </section>

      <footer className="mt-8 text-center text-[11px] leading-relaxed text-[var(--ink-muted)]">
        <p>{copy.privacyFooter}</p>
        <p className="mt-1">Powered by DocChaser (AGPL-3.0)</p>
      </footer>
    </main>
  );
}
