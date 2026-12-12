"use client";

import { useRef } from "react";

import { ATTACHMENT_ACCEPT } from "@/lib/attachmentAccept";
import { useLocale } from "@/lib/LocaleContext";

interface AttachmentSourceMenuProps {
  disabled?: boolean;
  driveEnabled: boolean;
  dropboxEnabled: boolean;
  /** Compact inline row (Notes +Add) vs stacked grid (TaskEdit). */
  layout?: "inline" | "grid";
  onDeviceFiles: (files: File[]) => void;
  onPickDrive: () => void;
  onPickDropbox: () => void;
}

const btnCls =
  "inline-flex items-center gap-1.5 rounded-md border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-medium text-zinc-600 dark:text-slate-300 hover:border-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors";

/**
 * Device / Drive / Dropbox sources for note & task attachments.
 */
export default function AttachmentSourceMenu({
  disabled,
  driveEnabled,
  dropboxEnabled,
  layout = "inline",
  onDeviceFiles,
  onPickDrive,
  onPickDropbox,
}: AttachmentSourceMenuProps) {
  const { t } = useLocale();
  const fileRef = useRef<HTMLInputElement>(null);

  const wrap =
    layout === "grid"
      ? "grid grid-cols-1 sm:grid-cols-3 gap-2"
      : "flex flex-wrap items-center gap-1.5";

  return (
    <div className={wrap}>
      <button
        type="button"
        className={btnCls}
        disabled={disabled}
        onClick={() => fileRef.current?.click()}
        data-testid="attach-source-device"
      >
        <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
        </svg>
        {t("notes.attachSourceDevice")}
      </button>
      {driveEnabled && (
        <button
          type="button"
          className={btnCls}
          disabled={disabled}
          onClick={onPickDrive}
          data-testid="attach-source-drive"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden>
            <path fill="#0F9D58" d="M7.7 3h8.6l5.2 9-4.3 7.5-5.2-9z" opacity=".85" />
            <path fill="#4285F4" d="M2.5 12 7.7 3l4.3 7.5L6.8 19.5z" opacity=".85" />
            <path fill="#F4B400" d="M6.8 19.5 12 10.5h9.5l-4.3 9z" opacity=".85" />
          </svg>
          {t("notes.attachSourceDrive")}
        </button>
      )}
      {dropboxEnabled && (
        <button
          type="button"
          className={btnCls}
          disabled={disabled}
          onClick={onPickDropbox}
          data-testid="attach-source-dropbox"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#0061FF" aria-hidden>
            <path d="M6 2 0 6l6 4 6-4zm12 0-6 4 6 4 6-4zM0 14l6 4 6-4-6-4zm18-4-6 4 6 4 6-4zM6 19.5l6 4 6-4-6-4z" />
          </svg>
          {t("notes.attachSourceDropbox")}
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (list.length) onDeviceFiles(list);
        }}
      />
    </div>
  );
}
