import { ApiClientError, parseApiErrorFromBody, throwApiError } from "@/lib/apiErrors";
import { API_BASE_URL } from "./core";
import type { ClipSource } from "./clipSource";
import type { Todo } from "./todos";

export interface Note {
  id: string;
  userId: string;
  title: string;
  content: string;
  pinned: boolean;
  folder?: string;
  tags?: string[];
  todoId?: string | null;
  projectId?: string | null;
  shared?: boolean;
  teamId?: string;
  /** UID of a specific collaborator this note is directly shared with. */
  sharedWithUid?: string;
  /** Resolved email of the collaborator (for display). */
  sharedWithEmail?: string;
  /** Allow the direct collaborator to edit title/content. */
  collaboratorWrite?: boolean;
  /** Email of the note owner — populated by the server for shared notes (display only). */
  ownerEmail?: string;
  createdAt: string;
  updatedAt: string;
  /** Present when the note is listed from the archive (soft-deleted). */
  archivedAt?: string;
  /** Workflow graph saved from a photo. Mirrors the first diagram block. */
  diagram?: NoteDiagram | null;
  /** Ordered text and diagram zones. Absent until the note is saved with blocks. */
  blocks?: NoteBlock[];
  /** Web clip provenance (Chrome extension). */
  source?: ClipSource;
}

export interface NoteDiagramNode {
  id: string;
  label: string;
  column?: string;
  /** Box on the source photo, as fractions of the frame (0–1). */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /** rect, round, ellipse, or diamond. */
  shape?: "rect" | "round" | "ellipse" | "diamond";
  /** Named ink. The canvas maps it to a fixed color. */
  color?: "emerald" | "sky" | "amber" | "rose" | "violet" | "zinc";
}

export interface NoteDiagramEdge {
  from: string;
  to: string;
}

export interface NoteDiagram {
  nodes: NoteDiagramNode[];
  edges: NoteDiagramEdge[];
  updatedAt?: string;
}

export interface NoteTextBlock {
  id: string;
  type: "text";
  html: string;
}

export interface NoteDiagramBlock {
  id: string;
  type: "diagram";
  nodes: NoteDiagramNode[];
  edges: NoteDiagramEdge[];
  updatedAt?: string;
}

export type NoteBlock = NoteTextBlock | NoteDiagramBlock;

export interface NoteFolderSummary {
  name: string;
  createdAt: string;
  noteCount: number;
  persisted: boolean;
  projectId?: string;
}

export async function getNoteFolders(): Promise<NoteFolderSummary[]> {
  const res = await fetch(`${API_BASE_URL}/notes/folders`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger les dossiers");
  return res.json();
}

export async function createNoteFolderApi(name: string): Promise<{ name: string; createdAt: string; updatedAt: string }> {
  const res = await fetch(`${API_BASE_URL}/notes/folders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
    credentials: "include",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Impossible de créer le dossier");
  }
  return res.json();
}

export async function deleteNoteFolderApi(name: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/notes/folders/${encodeURIComponent(name)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string; code?: string };
    const e = new Error(err.message ?? "Impossible de supprimer le dossier") as Error & { code?: string };
    e.code = err.code;
    throw e;
  }
}

export async function getNotes(): Promise<Note[]> {
  const res = await fetch(`${API_BASE_URL}/notes`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger les notes");
  return res.json();
}

export async function getSharedNotes(): Promise<Note[]> {
  const res = await fetch(`${API_BASE_URL}/notes/shared`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger les notes partagées");
  return res.json();
}

export async function getNotesByTodo(todoId: string): Promise<Note[]> {
  const res = await fetch(`${API_BASE_URL}/notes/by-todo/${todoId}`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger les notes");
  return res.json();
}

export async function getNoteApi(id: string): Promise<Note> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(id)}`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger la note");
  return res.json();
}

export async function getTodoNoteMap(): Promise<Record<string, string>> {
  const res = await fetch(`${API_BASE_URL}/notes/todo-note-map`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger la carte notes-tâches");
  return res.json();
}

export async function createNoteApi(input: {
  title?: string;
  content?: string;
  id?: string;
  folder?: string;
  tags?: string[];
  todoId?: string;
  projectId?: string;
  shared?: boolean;
  teamId?: string;
}): Promise<Note> {
  const res = await fetch(`${API_BASE_URL}/notes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    credentials: "include",
  });
  if (!res.ok) throw new Error("Impossible de créer la note");
  return res.json();
}

export async function updateNoteApi(id: string, input: {
  title?: string;
  content?: string;
  pinned?: boolean;
  folder?: string;
  tags?: string[];
  todoId?: string | null;
  projectId?: string | null;
  shared?: boolean;
  teamId?: string;
  sharedWithEmail?: string | null;
  collaboratorWrite?: boolean;
  blocks?: NoteBlock[];
}): Promise<Note> {
  const res = await fetch(`${API_BASE_URL}/notes/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    credentials: "include",
  });
  if (!res.ok) throw new Error("Impossible de mettre à jour la note");
  return res.json();
}

export async function deleteNoteApi(id: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/notes/${id}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new Error("Impossible de supprimer la note");
}

export interface NoteRevisionMeta {
  id: string;
  at: string;
  byUid: string;
  byEmail?: string;
}

export async function listNoteRevisions(noteId: string): Promise<NoteRevisionMeta[]> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/revisions`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Impossible de charger l'historique");
  const data = (await res.json()) as { revisions: NoteRevisionMeta[] };
  return data.revisions;
}

export async function restoreNoteRevision(noteId: string, revId: string): Promise<Note> {
  const res = await fetch(
    `${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/revisions/${encodeURIComponent(revId)}/restore`,
    { method: "POST", credentials: "include" },
  );
  if (!res.ok) throw new Error("Impossible de restaurer la version");
  return res.json();
}

export async function getArchivedNotes(): Promise<Note[]> {
  const res = await fetch(`${API_BASE_URL}/notes/archived`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger les notes archivées");
  return res.json();
}

export async function restoreArchivedNoteApi(id: string): Promise<Note> {
  const res = await fetch(`${API_BASE_URL}/notes/archived/${id}/restore`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Impossible de restaurer la note");
  return res.json();
}

export async function purgeArchivedNoteApi(id: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/notes/archived/${id}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new Error("Impossible de supprimer la note définitivement");
}

export async function syncNotesApi(notes: Array<{
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  pinned?: boolean;
  folder?: string;
  blocks?: NoteBlock[];
}>): Promise<Note[]> {
  const res = await fetch(`${API_BASE_URL}/notes/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ notes }),
    credentials: "include",
  });
  if (!res.ok) throw new Error("Sync failed");
  return res.json();
}

export async function exportNotesMarkdown(): Promise<void> {
  return exportNotes("md");
}

export async function exportNotes(format: "csv" | "json" | "md"): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/notes/export?format=${format}`, { credentials: "include" });
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const ext = format === "json" ? "json" : format === "csv" ? "csv" : "md";
  a.download = `wroket-notes.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importNotesFile(file: File): Promise<{ created: number; errors: Array<{ row: number; message: string }>; total: number }> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${API_BASE_URL}/notes/import`, { method: "POST", body: fd, credentials: "include" });
  if (!res.ok) throw new Error("Import failed");
  return res.json();
}

// ---- Note Attachments ----

export interface NoteAttachment {
  id: string;
  noteId: string;
  ownerUid: string;
  originalName: string;
  storageKey: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface NoteAttachmentsResponse {
  noteAttachments: NoteAttachment[];
  taskAttachments: Array<{
    id: string;
    todoId: string;
    userId: string;
    originalName: string;
    mimeType: string;
    size: number;
    createdAt: string;
  }>;
}

export async function getNoteAttachments(noteId: string): Promise<NoteAttachmentsResponse> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/attachments`, { credentials: "include" });
  if (!res.ok) throw new Error("Impossible de charger les pièces jointes");
  return res.json();
}

export async function uploadNoteAttachment(
  noteId: string,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ attachment?: NoteAttachment; taskAttachmentId?: string; linkedToTaskId?: string }> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.withCredentials = true;
    xhr.open("POST", `${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/attachments`);
    if (onProgress) {
      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      });
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
        return;
      }
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      reject(parseApiErrorFromBody(body, xhr.status, "notes.attachError"));
    };
    xhr.onerror = () => reject(new ApiClientError("Erreur réseau", 0));
    xhr.send(fd);
  });
}

export function getNoteAttachmentDownloadUrl(noteId: string, attachmentId: string): string {
  return `${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/attachments/${encodeURIComponent(attachmentId)}`;
}

export function getTaskAttachmentViaNoteUrl(noteId: string, todoId: string, attachmentId: string): string {
  return `${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/task-attachments/${encodeURIComponent(todoId)}/${encodeURIComponent(attachmentId)}`;
}

// ---- OCR (photo → text preview) ----

export interface OcrConfig {
  enabled: boolean;
  dailyLimit: number;
  remaining: number;
}

export type OcrSource = "device" | "camera" | "drop" | "paste" | "gdrive" | "dropbox" | "attachment";

export interface OcrResult {
  text: string;
  detectedLanguages: Array<{ code: string; confidence: number }>;
  code?: "OCR_NO_TEXT";
}

/** Flag + remaining daily quota; resolves to disabled on any error. */
export async function getOcrConfig(): Promise<OcrConfig> {
  try {
    const res = await fetch(`${API_BASE_URL}/notes/ocr/config`, { credentials: "include" });
    if (!res.ok) return { enabled: false, dailyLimit: 0, remaining: 0 };
    return (await res.json()) as OcrConfig;
  } catch {
    return { enabled: false, dailyLimit: 0, remaining: 0 };
  }
}

/** OCR on a normalized image blob. @throws ApiClientError with OCR_* codes. */
export async function ocrNoteImage(
  noteId: string,
  image: Blob,
  options: { languageHint?: string; source?: OcrSource } = {},
): Promise<OcrResult> {
  const fd = new FormData();
  fd.append("file", image, "ocr.jpg");
  if (options.languageHint) fd.append("languageHint", options.languageHint);
  if (options.source) fd.append("source", options.source);
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/ocr`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });
  if (!res.ok) await throwApiError(res, "errors.code.OCR_PROVIDER_ERROR");
  return (await res.json()) as OcrResult;
}

/** OCR on an existing image attachment (note or linked task). @throws ApiClientError. */
export async function ocrNoteAttachment(
  noteId: string,
  attachmentId: string,
  options: { languageHint?: string } = {},
): Promise<OcrResult> {
  const res = await fetch(
    `${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/attachments/${encodeURIComponent(attachmentId)}/ocr`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options.languageHint ? { languageHint: options.languageHint } : {}),
      credentials: "include",
    },
  );
  if (!res.ok) await throwApiError(res, "errors.code.OCR_PROVIDER_ERROR");
  return (await res.json()) as OcrResult;
}

export interface SpawnTaskItem {
  clientKey: string;
  title: string;
  deadline?: string | null;
  priority?: "low" | "medium" | "high";
  column?: string | null;
  assignedTo?: string | null;
}

export interface SpawnTasksResult {
  created: Array<{ clientKey: string; id: string; title: string; alreadyExisted: boolean }>;
  failed: Array<{ clientKey: string; message: string; code?: string }>;
  dependenciesApplied: boolean;
  dependencySkipped?: string;
  phasesCreated: string[];
}

/** Tasks already created from this note by the current user. */
export async function listSpawnedTasks(noteId: string): Promise<Todo[]> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/spawned-tasks`, {
    credentials: "include",
  });
  if (!res.ok) await throwApiError(res, "errors.fallback.generic");
  return (await res.json()) as Todo[];
}

/**
 * Create the confirmed lines as tasks. Does not change the note's `todoId`.
 * Broadcasts a todo refresh so project and agenda views pick them up.
 */
export async function spawnTasksFromNote(
  noteId: string,
  body: {
    projectId?: string | null;
    phaseId?: string | null;
    parentId?: string | null;
    createPhases?: boolean;
    items: SpawnTaskItem[];
    edges?: NoteDiagramEdge[];
  },
): Promise<SpawnTasksResult> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/spawn-tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  if (!res.ok) await throwApiError(res, "errors.fallback.generic");
  const result = (await res.json()) as SpawnTasksResult;
  const { broadcastTodosMutated } = await import("../todoSyncBroadcast");
  broadcastTodosMutated();
  if (result.phasesCreated.length > 0) {
    const { broadcastResourceChange } = await import("../useResourceSync");
    broadcastResourceChange("projects");
  }
  return result;
}

export interface TaskSuggestConfig {
  enabled: boolean;
  dailyLimit: number;
  remaining: number;
}

export interface SuggestedTask {
  title: string;
  deadline: string;
  priority: "low" | "medium" | "high";
}

export async function getTaskSuggestConfig(): Promise<TaskSuggestConfig> {
  try {
    const res = await fetch(`${API_BASE_URL}/notes/task-suggestions/config`, { credentials: "include" });
    if (!res.ok) return { enabled: false, dailyLimit: 0, remaining: 0 };
    return (await res.json()) as TaskSuggestConfig;
  } catch {
    return { enabled: false, dailyLimit: 0, remaining: 0 };
  }
}

/** Ask for a task list from note text. Stores nothing. */
export async function suggestTasksFromNote(noteId: string, text: string): Promise<SuggestedTask[]> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/task-suggestions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ consent: "yes", text }),
  });
  if (!res.ok) await throwApiError(res, "errors.code.TASK_SUGGEST_PROVIDER_ERROR");
  const body = (await res.json()) as { tasks?: SuggestedTask[] };
  return body.tasks ?? [];
}

export interface DiagramConfig {
  enabled: boolean;
  dailyLimit: number;
  remaining: number;
}

export async function getDiagramConfig(): Promise<DiagramConfig> {
  try {
    const res = await fetch(`${API_BASE_URL}/notes/diagram/config`, { credentials: "include" });
    if (!res.ok) return { enabled: false, dailyLimit: 0, remaining: 0 };
    return (await res.json()) as DiagramConfig;
  } catch {
    return { enabled: false, dailyLimit: 0, remaining: 0 };
  }
}

/** Propose a workflow graph. Requires `consent`. Nothing is stored. */
export async function recognizeNoteDiagram(
  noteId: string,
  image: Blob,
): Promise<{ nodes: NoteDiagramNode[]; edges: NoteDiagramEdge[]; aside?: string; provider?: "mock" | "vertex" }> {
  const fd = new FormData();
  fd.append("file", image, "diagram.jpg");
  fd.append("consent", "yes");
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/diagram`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });
  if (!res.ok) await throwApiError(res, "errors.code.DIAGRAM_PROVIDER_ERROR");
  return (await res.json()) as { nodes: NoteDiagramNode[]; edges: NoteDiagramEdge[]; aside?: string; provider?: "mock" | "vertex" };
}

/** Persist a confirmed graph, or clear it when `diagram` is null. */
export async function saveNoteDiagram(
  noteId: string,
  diagram: { nodes: NoteDiagramNode[]; edges: NoteDiagramEdge[] } | null,
  blockId?: string,
): Promise<Note> {
  const res = await fetch(`${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/diagram`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(blockId ? { diagram, blockId } : { diagram }),
  });
  if (!res.ok) await throwApiError(res, "errors.fallback.generic");
  return (await res.json()) as Note;
}

export async function deleteNoteAttachment(noteId: string, attachmentId: string): Promise<void> {
  const res = await fetch(
    `${API_BASE_URL}/notes/${encodeURIComponent(noteId)}/attachments/${encodeURIComponent(attachmentId)}`,
    { method: "DELETE", credentials: "include" },
  );
  if (!res.ok) throw new Error("Impossible de supprimer la pièce jointe");
}
