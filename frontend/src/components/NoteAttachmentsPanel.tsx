"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import AttachmentSourceMenu from "@/components/AttachmentSourceMenu";
import { SoftLockHint, PlanBadge } from "@/components/SoftLock";
import { useLocale } from "@/lib/LocaleContext";
import { ApiClientError } from "@/lib/apiErrors";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_NOTE,
  MAX_ATTACHMENTS_PER_TASK,
} from "@/lib/attachmentAccept";
import { CloudPickerError } from "@/lib/cloudPickers/common";
import {
  isDropboxChooserConfigured,
  pickAttachmentFromDropbox,
  preloadDropboxChooser,
} from "@/lib/cloudPickers/dropboxChooser";
import {
  isGoogleDrivePickerConfigured,
  pickAttachmentFromGoogleDrive,
  preloadGoogleDrivePicker,
} from "@/lib/cloudPickers/googleDrivePicker";
import { takeUpToCapacity, uploadSequentially } from "@/lib/uploadQueue";
import {
  getNoteAttachments,
  uploadNoteAttachment,
  deleteNoteAttachment,
  getNoteAttachmentDownloadUrl,
  getTaskAttachmentViaNoteUrl,
  type NoteAttachment,
  type NoteAttachmentsResponse,
} from "@/lib/api/notes";

/**
 * Loads an authenticated attachment as an object URL for thumbnail preview.
 */
function useAttachmentThumb(url: string | null, isImage: boolean): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url || !isImage) {
      setSrc(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    void fetch(url, { credentials: "include" })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error("thumb"))))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, isImage]);
  return src;
}

function AttachmentThumb({
  href,
  mime,
  name,
}: {
  href: string;
  mime: string;
  name: string;
}) {
  const isImage = mime.startsWith("image/");
  const thumb = useAttachmentThumb(href, isImage);
  if (isImage && thumb) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- blob: object URL from authenticated fetch
      <img
        src={thumb}
        alt={name}
        className="block w-32 h-32 sm:w-40 sm:h-40 rounded-lg object-cover border border-zinc-200 dark:border-slate-700 shrink-0 bg-zinc-50 dark:bg-slate-800 shadow-sm"
      />
    );
  }
  return (
    <span className="inline-flex w-32 h-32 sm:w-40 sm:h-40 items-center justify-center rounded-lg border border-zinc-200 dark:border-slate-700 bg-zinc-50 dark:bg-slate-800 text-zinc-400 dark:text-slate-500 shrink-0">
      <FileIcon mime={mime} />
    </span>
  );
}

interface TaskAttachmentPreview {
  id: string;
  todoId: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

interface NoteAttachmentsPanelProps {
  noteId: string;
  /** If the note is linked to a task, this todoId is set. */
  todoId?: string | null;
  /** Whether the current user owns the note (can upload / delete). */
  isOwner: boolean;
  /** Free-tier lock (same as TaskEdit SoftLock for attachments). */
  freeTierLocked?: boolean;
  /** When set, image attachments get an "Extract text" (OCR) action. */
  onExtractText?: (att: { id: string; name: string }) => void;
  /** Bump to reload the list after an external upload. */
  refreshKey?: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

function FileIcon({ mime }: { mime: string }) {
  const isImage = mime.startsWith("image/");
  const isPdf = mime === "application/pdf";
  return (
    <svg
      className="w-4 h-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      {isImage ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 4.5h18A.75.75 0 0121 5.25v13.5a.75.75 0 01-.75.75H3.75A.75.75 0 013 18.75V5.25A.75.75 0 013.75 4.5z" />
      ) : isPdf ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13" />
      )}
    </svg>
  );
}

function ExtractTextButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
    >
      {label}
    </button>
  );
}

export default function NoteAttachmentsPanel({
  noteId,
  todoId,
  isOwner,
  freeTierLocked = false,
  onExtractText,
  refreshKey,
}: NoteAttachmentsPanelProps) {
  const { t, locale } = useLocale();
  const [data, setData] = useState<NoteAttachmentsResponse | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quotaLocked, setQuotaLocked] = useState(false);
  const fileInputId = `note-attach-input-${noteId}`;

  const locked = freeTierLocked || quotaLocked;
  const maxCap = todoId ? MAX_ATTACHMENTS_PER_TASK : MAX_ATTACHMENTS_PER_NOTE;
  const driveEnabled = useMemo(() => isGoogleDrivePickerConfigured(), []);
  const dropboxEnabled = useMemo(() => isDropboxChooserConfigured(), []);

  useEffect(() => {
    setData(null);
    setQuotaLocked(false);
    getNoteAttachments(noteId).then(setData).catch(() => setData({ noteAttachments: [], taskAttachments: [] }));
  }, [noteId, refreshKey]);

  useEffect(() => {
    if (driveEnabled) preloadGoogleDrivePicker().catch(() => {});
    if (dropboxEnabled) preloadDropboxChooser().catch(() => {});
  }, [driveEnabled, dropboxEnabled]);

  const uploadFiles = useCallback(
    async (list: File[]) => {
      if (!list.length || locked) return;

      const noteAtts = data?.noteAttachments ?? [];
      const taskAtts = data?.taskAttachments ?? [];
      const currentCount = todoId ? taskAtts.length : noteAtts.length;
      const remaining = Math.max(0, maxCap - currentCount);
      if (remaining <= 0) {
        setError(t("notes.attachMaxReached"));
        return;
      }

      const { selected, overflow } = takeUpToCapacity(list, remaining);
      const oversized = selected.filter((f) => f.size > MAX_ATTACHMENT_BYTES);
      const toUpload = selected.filter((f) => f.size <= MAX_ATTACHMENT_BYTES);

      setError(null);
      if (oversized.length > 0 && toUpload.length === 0) {
        setError(t("errors.code.ATTACHMENT_TOO_LARGE"));
        return;
      }

      setUploading(true);
      setUploadLabel(
        t("notes.attachProgress")
          .replace("{{done}}", "0")
          .replace("{{total}}", String(toUpload.length)),
      );

      const { results, errors } = await uploadSequentially(
        toUpload,
        async (file) => uploadNoteAttachment(noteId, file),
        (done, total) => {
          setUploadLabel(
            t("notes.attachProgress")
              .replace("{{done}}", String(done))
              .replace("{{total}}", String(total)),
          );
        },
      );

      try {
        const fresh = await getNoteAttachments(noteId);
        setData(fresh);
      } catch {
        /* keep previous list */
      }

      const msgs: string[] = [];
      if (overflow > 0 || oversized.length > 0) {
        msgs.push(
          t("notes.attachCapOverflow")
            .replace("{{sent}}", String(results.length))
            .replace("{{skipped}}", String(overflow + oversized.length)),
        );
      }
      if (errors.length > 0) {
        const first = errors[0]!.error;
        if (first instanceof ApiClientError && first.code === "FREE_QUOTA_ATTACHMENTS") {
          setQuotaLocked(true);
          msgs.push(t("errors.code.FREE_QUOTA_ATTACHMENTS"));
        } else if (errors.length === toUpload.length) {
          msgs.push(first.message || t("notes.attachError"));
        } else {
          msgs.push(
            t("notes.attachPartialError")
              .replace("{{ok}}", String(results.length))
              .replace("{{fail}}", String(errors.length)),
          );
        }
      }
      setError(msgs.length ? msgs.join(" ") : null);
      setUploading(false);
      setUploadLabel(null);
    },
    [data, locked, maxCap, noteId, t, todoId],
  );

  const cloudErrorMessage = useCallback(
    (err: unknown) => {
      if (err instanceof CloudPickerError) {
        if (err.code === "PICKER_NATIVE_DOC") return t("notes.attachCloudNativeDoc");
        if (err.message === "too large") return t("errors.code.ATTACHMENT_TOO_LARGE");
        if (err.code === "PICKER_NOT_CONFIGURED") return t("notes.attachCloudUnavailable");
        return t("notes.attachCloudError");
      }
      return err instanceof Error ? err.message : t("notes.attachCloudError");
    },
    [t],
  );

  const pickFromDrive = useCallback(async () => {
    if (locked || uploading) return;
    try {
      const picked = await pickAttachmentFromGoogleDrive(locale === "fr" ? "fr" : "en");
      if (picked) await uploadFiles([picked.file]);
    } catch (err) {
      setError(cloudErrorMessage(err));
    }
  }, [cloudErrorMessage, locale, locked, uploadFiles, uploading]);

  const pickFromDropbox = useCallback(async () => {
    if (locked || uploading) return;
    try {
      const picked = await pickAttachmentFromDropbox();
      if (picked) await uploadFiles([picked.file]);
    } catch (err) {
      setError(cloudErrorMessage(err));
    }
  }, [cloudErrorMessage, locked, uploadFiles, uploading]);

  const handleDelete = async (att: NoteAttachment) => {
    if (!window.confirm(t("notes.attachDeleteConfirm"))) return;
    try {
      await deleteNoteAttachment(noteId, att.id);
      setData((prev) =>
        prev ? { ...prev, noteAttachments: prev.noteAttachments.filter((a) => a.id !== att.id) } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("notes.attachError"));
    }
  };

  const noteAtts: NoteAttachment[] = data?.noteAttachments ?? [];
  const taskAtts: TaskAttachmentPreview[] = (data?.taskAttachments ?? []).map((a) => ({
    ...a,
    todoId: todoId ?? "",
  }));

  const total = noteAtts.length + taskAtts.length;
  const atCap = (todoId ? taskAtts.length : noteAtts.length) >= maxCap;

  return (
    <div
      id="note-attachments-panel"
      className="border-t border-zinc-100 dark:border-slate-800 px-4 sm:px-6 py-3 bg-white dark:bg-slate-900"
    >
      <div className="w-full">
      <div className="flex items-center justify-between mb-2 gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-slate-500 inline-flex items-center gap-2">
          {t("notes.attachments")}{total > 0 ? ` · ${total}` : ""}
          {locked && isOwner ? <PlanBadge tier="freeQuota" /> : null}
        </span>
        {isOwner && !(locked || atCap) && (
          <div className="flex flex-col items-end gap-1" data-testid="note-attach-add">
            {uploading ? (
              <span className="text-xs text-zinc-500 dark:text-slate-400">
                {uploadLabel ?? t("notes.attachUploading")}
              </span>
            ) : (
              <AttachmentSourceMenu
                disabled={uploading || locked}
                driveEnabled={driveEnabled}
                dropboxEnabled={dropboxEnabled}
                onDeviceFiles={(files) => void uploadFiles(files)}
                onPickDrive={() => void pickFromDrive()}
                onPickDropbox={() => void pickFromDropbox()}
              />
            )}
            {/* Hidden input kept for paperclip toolbar programmatic click / label fallback. */}
            <input
              id={fileInputId}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.zip,.json"
              disabled={uploading || locked}
              aria-hidden
              onChange={(ev) => {
                const list = Array.from(ev.target.files ?? []);
                ev.target.value = "";
                void uploadFiles(list);
              }}
            />
          </div>
        )}
        {isOwner && (locked || atCap) && (
          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-400 dark:text-slate-500 opacity-50"
            title={atCap ? t("notes.attachMaxReached") : undefined}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {t("notes.attachUpload")}
          </span>
        )}
      </div>

      {locked && isOwner && (
        <SoftLockHint tier="freeQuota" hintKey="quota.free.attachmentsDisabled" className="mb-2" />
      )}

      {uploading && (
        <div className="mb-2.5 rounded-md border border-zinc-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 p-2">
          <div className="h-1.5 bg-zinc-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full w-1/2 bg-emerald-500 dark:bg-emerald-400 rounded-full animate-pulse" />
          </div>
          <p className="text-[10px] text-zinc-500 dark:text-slate-400 mt-1">
            {uploadLabel ?? t("notes.attachUploading")}
          </p>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 mb-2 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-2 py-1">
          {error}{" "}
          {quotaLocked || freeTierLocked ? (
            <Link href="/pricing" className="font-medium underline underline-offset-2">
              {t("settings.viewAllPlans")}
            </Link>
          ) : null}
        </p>
      )}

      {total === 0 && !uploading && (
        <p className="text-xs text-zinc-400 dark:text-slate-500 py-1">
          {t("notes.attachNone")}
        </p>
      )}

      <ul className="space-y-1.5">
        {noteAtts.map((att) => {
          const href = getNoteAttachmentDownloadUrl(noteId, att.id);
          return (
          <li key={att.id} className="flex items-start gap-3 text-xs group">
            <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0 block">
              <AttachmentThumb href={href} mime={att.mimeType} name={att.originalName} />
            </a>
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-zinc-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 underline-offset-2 hover:underline font-medium"
              >
                {att.originalName}
              </a>
              {onExtractText && att.mimeType.startsWith("image/") && (
                <ExtractTextButton
                  label={t("notes.ocr.extract")}
                  onClick={() => onExtractText({ id: att.id, name: att.originalName })}
                />
              )}
              <span className="text-zinc-400 dark:text-slate-500 shrink-0">{formatBytes(att.size)}</span>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => void handleDelete(att)}
                  className="opacity-0 group-hover:opacity-100 text-zinc-300 hover:text-red-500 transition-all"
                  title={t("notes.attachDelete")}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </li>
          );
        })}

        {taskAtts.map((att) => {
          const href = getTaskAttachmentViaNoteUrl(noteId, att.todoId, att.id);
          return (
          <li key={att.id} className="flex items-start gap-3 text-xs group">
            <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0 block" title={t("notes.attachFromTask")}>
              <AttachmentThumb href={href} mime={att.mimeType} name={att.originalName} />
            </a>
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 underline-offset-2 hover:underline font-medium"
                title={t("notes.attachFromTask")}
              >
                {att.originalName}
              </a>
              <span className="text-[9px] font-medium text-indigo-400 dark:text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded shrink-0">
                {t("notes.attachTaskBadge")}
              </span>
              {onExtractText && att.mimeType.startsWith("image/") && (
                <ExtractTextButton
                  label={t("notes.ocr.extract")}
                  onClick={() => onExtractText({ id: att.id, name: att.originalName })}
                />
              )}
              <span className="text-zinc-400 dark:text-slate-500 shrink-0">{formatBytes(att.size)}</span>
            </div>
          </li>
          );
        })}
      </ul>
      </div>
    </div>
  );
}
