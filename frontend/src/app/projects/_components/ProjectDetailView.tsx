"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";

import { useAuth } from "@/components/AuthContext";
import AppShell from "@/components/AppShell";
import CommentHoverIcon from "@/components/CommentHoverIcon";
import ExportImportDropdown from "@/components/ExportImportDropdown";
import DeleteTaskDialog from "@/components/DeleteTaskDialog";
import ConfirmDialog from "@/components/ConfirmDialog";
import SlotPicker, { ScheduledSlotBadge } from "@/components/SlotPicker";
import PageScheduleModal from "@/components/PageScheduleModal";
import EarlyBirdUnlockCard from "@/components/EarlyBirdUnlockCard";
import AssistPmoPanel from "@/components/AssistPmoPanel";
import { SoftLockHint, PlanBadge } from "@/components/SoftLock";
import SubtaskModal from "@/components/SubtaskModal";
import ContactEmailSuggestInput from "@/components/ContactEmailSuggestInput";
import TaskEditModal from "@/components/TaskEditModal";
import TaskNoteModal from "@/components/TaskNoteModal";
import TaskBlockedModal, { type TaskBlockerInfo } from "@/components/TaskBlockedModal";
import ViewportOverlay, { sheetPanelClass } from "@/components/ui/ViewportOverlay";
import { useNarrowVisualViewport } from "@/hooks/useVisualViewportRect";
import { useToast } from "@/components/Toast";
import {
  affectedIdsForDelete,
  applyOptimisticDeleteToList,
  restoreTodosInList,
  runOptimisticTaskDelete,
  snapshotAffectedTodos,
} from "@/lib/optimisticTaskDelete";
import {
  updateProject,
  getProjectTodos,
  createTodo,
  updateTodo,
  deleteTodo as apiDeleteTodo,
  reorderTodos as reorderTodosApi,
  createPhase,
  updatePhaseApi,
  deletePhaseApi,
  getProject as fetchProject,
  getProjectAccess,
  putProjectAccess,
  createProject,
  convertPhaseToSubproject,
  convertSubprojectToPhase,
  exportProjectData,
  importProjectTasksFile,
  lookupUser,
  getCollaborators,
  getCommentCounts,
  getTodoNoteMap,
  getNoteApi,
  getNotesByTodo,
  createNoteApi,
  type Collaborator,
  type ProjectAccessEntry,
  type ProjectAccessInfo,
  type Note,
} from "@/lib/api";
import { updateTodoApi } from "@/lib/api/todos";
import { displayTodoTitle } from "@/lib/todoDisplay";
import { deadlineLabel } from "@/lib/deadlineUtils";
import { EFFORT_BADGES } from "@/lib/effortBadges";
import { PRIORITY_BADGES } from "@/lib/todoConstants";
import { useUserLookup } from "@/lib/userUtils";
import { useTaskEditAutoSave } from "@/lib/useTaskEditAutoSave";
import { personalProjectsCreateBlocked, personalTaskCreateBlocked } from "@/lib/freeQuota";
import { formatUserFacingError } from "@/lib/apiErrors";
import { newClientEntityId } from "@/lib/newClientId";
import { trackFunnelEvent } from "@/lib/productAnalytics";

import PageHelpButton from "@/components/PageHelpButton";
import InfoHint from "@/components/InfoHint";
import DashboardImportModal from "@/components/DashboardImportModal";
import TaskImportModal from "@/components/TaskImportModal";

import GanttChart, { hasGanttExportData } from "./GanttChart";
import TaskMoveConstraintModal, { type TaskMoveModalState } from "./TaskMoveConstraintModal";
import { executeTaskMove, computePhaseReorderIds } from "@/lib/projectTaskMove";
import { broadcastResourceChange } from "@/lib/useResourceSync";
import type { MoveTodoPayload, MoveTodoStrategy } from "@/lib/api/todos";
import ProjectSteeringPanel from "./ProjectSteeringPanel";
import ProjectShareLinksPanel from "@/components/ProjectShareLinksPanel";
import ClientPortalPanel from "@/components/ClientPortalPanel";
import ProjectTimesheetPanel from "@/components/ProjectTimesheetPanel";
import ProjectMilestonesPanel from "./ProjectMilestonesPanel";
import ProjectCustomFieldsPanel from "./ProjectCustomFieldsPanel";
import ProjectDocsTab from "./ProjectDocsTab";
import { captureElementToPng, downloadSteeringPdf } from "@/lib/steeringPdfExport";
import { computeProjectSteering, steeringSnapshotToCsv } from "@/lib/projectSteering";
import { DroppablePhaseColumn, DraggableKanbanCard, SortablePhaseContainer, SortableBoardTaskRow, SortableSubtaskList, SortableSubtaskRow, SortableKanbanPhaseColumn, KanbanPhaseContext, SortableBoardPhaseSection, BoardPhaseContext } from "./DndWrappers";
import { formatMins, DETAIL_TABS, parseDetailTab } from "./types";
import type { Project, ProjectPhase, Todo, Priority, Effort, TodoStatus, AuthMeResponse, TranslationKey, DetailTab, Team } from "./types";

interface ProjectDetailViewProps {
  selectedProject: Project;
  setSelectedProject: (p: Project | null) => void;
  projects: Project[];
  setProjects: React.Dispatch<React.SetStateAction<Project[]>>;
  projectTodos: Todo[];
  setProjectTodos: React.Dispatch<React.SetStateAction<Todo[]>>;
  loadingTodos: boolean;
  user: AuthMeResponse | null;
  t: (key: TranslationKey) => string;
  locale: string;
  loadProjects: () => Promise<unknown>;
  teams: Team[];
  onTaskImportSuccess?: () => void;
}

export default function ProjectDetailView({
  selectedProject,
  setSelectedProject,
  projects,
  setProjects,
  projectTodos,
  setProjectTodos,
  loadingTodos,
  user,
  t,
  locale,
  loadProjects,
  teams,
  onTaskImportSuccess,
}: ProjectDetailViewProps) {
  const { toast } = useToast();
  const { refresh } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resolveUser, displayName, cacheRef } = useUserLookup();
  const meUid = user?.uid ?? null;
  const canConvertToSubproject = !selectedProject.parentProjectId;
  const [, setCollaborators] = useState<Collaborator[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [todoNoteIds, setTodoNoteIds] = useState<Record<string, string>>({});
  const [taskNoteModal, setTaskNoteModal] = useState<{ note: Note; taskTitle: string; todo: Todo } | null>(null);
  const noteActionInFlight = useRef<string | null>(null);

  useEffect(() => {
    getCollaborators()
      .then((c) => setCollaborators(c.filter((co) => co.status === "active")))
      .catch(() => {});
    getCommentCounts()
      .then(setCommentCounts)
      .catch(() => {});
    getTodoNoteMap()
      .then(setTodoNoteIds)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const uids = new Set<string>();
    for (const td of projectTodos) {
      if (td.assignedTo && !cacheRef.current[td.assignedTo]) uids.add(td.assignedTo);
      if (td.userId && td.userId !== meUid && !cacheRef.current[td.userId]) uids.add(td.userId);
    }
    uids.forEach((uid) => resolveUser(uid));
  }, [projectTodos, meUid, cacheRef, resolveUser]);

  useEffect(() => {
    const id = selectedProject.id;
    const interval = setInterval(async () => {
      try {
        const todos = await getProjectTodos(id);
        setProjectTodos(todos);
      } catch { /* silent polling failure */ }
    }, 30_000);
    return () => clearInterval(interval);
  }, [selectedProject.id, setProjectTodos]);

  useEffect(() => {
    if (!selectedProject.teamId) {
      setAccessPanel(null);
      setRoleDraft({});
      return;
    }
    let cancelled = false;
    setAccessLoading(true);
    getProjectAccess(selectedProject.id)
      .then((info) => {
        if (cancelled) return;
        setAccessPanel(info);
        const draft: Record<string, string> = {};
        for (const email of info.roster) {
          const row = info.access.find((a) => a.email === email);
          draft[email] = row?.role ?? "";
        }
        setRoleDraft(draft);
      })
      .catch(() => {
        if (!cancelled) {
          setAccessPanel(null);
          setRoleDraft({});
        }
      })
      .finally(() => {
        if (!cancelled) setAccessLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedProject.id, selectedProject.teamId]);

  const parentDateRange = useMemo(() => {
    if (!selectedProject.parentProjectId) return { start: null as string | null, end: null as string | null };
    const parent = projects.find((p) => p.id === selectedProject.parentProjectId);
    if (!parent) return { start: null as string | null, end: null as string | null };
    const starts = parent.phases.map((p) => p.startDate).filter(Boolean) as string[];
    const ends = parent.phases.map((p) => p.endDate).filter(Boolean) as string[];
    return {
      start: starts.length ? starts.sort()[0] : null,
      end: ends.length ? ends.sort().reverse()[0] : null,
    };
  }, [selectedProject.parentProjectId, projects]);

  const getPhaseDateRange = useCallback((phaseId: string | null) => {
    if (!phaseId) return { start: null as string | null, end: null as string | null };
    const phase = selectedProject.phases.find((p) => p.id === phaseId);
    if (!phase) return { start: null as string | null, end: null as string | null };
    return { start: phase.startDate, end: phase.endDate };
  }, [selectedProject.phases]);

  const [detailTab, setDetailTabState] = useState<DetailTab>(
    () => parseDetailTab(searchParams.get("tab")) ?? "pilotage",
  );
  const [committeePackBusy, setCommitteePackBusy] = useState(false);
  const [baselineSnap, setBaselineSnap] = useState<{ at: string; health: string; completionRatio: number | null } | null>(null);

  const setDetailTab = useCallback(
    (tab: DetailTab) => {
      setDetailTabState(tab);
      const params = new URLSearchParams(searchParams.toString());
      params.set("project", selectedProject.id);
      params.set("tab", tab);
      router.replace(`/projects?${params.toString()}`, { scroll: false });
    },
    [router, searchParams, selectedProject.id],
  );

  useEffect(() => {
    const rawTab = searchParams.get("tab");
    const fromUrl = parseDetailTab(rawTab);
    if (fromUrl && fromUrl !== detailTab) setDetailTabState(fromUrl);
    // Normalize aliases in the address bar (`list` → `board`, `steering` → `pilotage`).
    if (rawTab && fromUrl && rawTab !== fromUrl) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", fromUrl);
      router.replace(`/projects?${params.toString()}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync URL → state only when tab param changes
  }, [searchParams]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`wroket.steeringBaseline.${selectedProject.id}`);
      setBaselineSnap(raw ? (JSON.parse(raw) as { at: string; health: string; completionRatio: number | null }) : null);
    } catch {
      setBaselineSnap(null);
    }
  }, [selectedProject.id]);

  const [fullScreen, setFullScreen] = useState(false);
  const [importChoiceOpen, setImportChoiceOpen] = useState(false);
  const [taskImportFile, setTaskImportFile] = useState<File | null>(null);
  const [projectArchiveConfirm, setProjectArchiveConfirm] = useState<{
    title: string;
    message: string;
    action: () => void;
  } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const [showAddPhase, setShowAddPhase] = useState(false);
  const [newPhaseName, setNewPhaseName] = useState("");
  const [newPhaseStart, setNewPhaseStart] = useState("");
  const [newPhaseEnd, setNewPhaseEnd] = useState("");

  const [editingPhaseId, setEditingPhaseId] = useState<string | null>(null);
  const [editPhaseName, setEditPhaseName] = useState("");
  const [editPhaseStart, setEditPhaseStart] = useState("");
  const [editPhaseEnd, setEditPhaseEnd] = useState("");

  const [showAddTask, setShowAddTask] = useState(false);
  const [addTaskPhaseId, setAddTaskPhaseId] = useState<string | null>(null);
  const [inlineAddPhaseId, setInlineAddPhaseId] = useState<string | null>(null);
  const [addTaskMoreOpen, setAddTaskMoreOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<Priority>("medium");
  const [newTaskEffort, setNewTaskEffort] = useState<Effort>("medium");
  const [newTaskStartDate, setNewTaskStartDate] = useState("");
  const [newTaskDeadline, setNewTaskDeadline] = useState("");
  const [newTaskAssignEmail, setNewTaskAssignEmail] = useState("");
  const [newTaskAssignedUser, setNewTaskAssignedUser] = useState<AuthMeResponse | null>(null);
  const [newTaskAssignError, setNewTaskAssignError] = useState<string | null>(null);
  const newTaskAssignTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [addingTask, setAddingTask] = useState(false);
  const addTaskInFlightRef = useRef(false);
  const [schedulePromptId, setSchedulePromptId] = useState<string | null>(null);
  const [schedulePickerTodo, setSchedulePickerTodo] = useState<Todo | null>(null);

  const [convertModal, setConvertModal] = useState<{ phaseId: string; phaseName: string } | null>(null);
  const [convertStep, setConvertStep] = useState<1 | 2>(1);
  const [convertSubName, setConvertSubName] = useState("");
  const [convertTaskMode, setConvertTaskMode] = useState<"flat" | "tasks_as_phases">("flat");
  const [convertSubtaskMode, setConvertSubtaskMode] = useState<"in_phase" | "unphased">("in_phase");
  const [convertSubmitting, setConvertSubmitting] = useState(false);
  const [mergingSubId, setMergingSubId] = useState<string | null>(null);

  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [editForm, setEditForm] = useState({ title: "", priority: "medium" as Priority, effort: "medium" as Effort, startDate: "", deadline: "", assignedTo: "" as string | null, estimatedMinutes: null as number | null, tags: [] as string[], recurrence: null as import("@/lib/api").Recurrence | null, projectId: null as string | null, blockedByTodoIds: [] as string[] });
  const [blockedModal, setBlockedModal] = useState<{ taskTitle: string; blockers: TaskBlockerInfo[] } | null>(null);
  const [editAssignEmail, setEditAssignEmail] = useState("");
  const [editAssignedUser, setEditAssignedUser] = useState<AuthMeResponse | null>(null);
  const [editAssignError, setEditAssignError] = useState<string | null>(null);
  const [assigningTodo, setAssigningTodo] = useState<Todo | null>(null);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignedUser, setAssignedUser] = useState<AuthMeResponse | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  const [subtaskParent, setSubtaskParent] = useState<Todo | null>(null);
  const [subtaskSubmitting, setSubtaskSubmitting] = useState(false);
  const subtaskCreateInFlightRef = useRef(false);

  const [phaseToDelete, setPhaseToDelete] = useState<{ id: string; name: string } | null>(null);
  const addTaskNarrow = useNarrowVisualViewport(showAddTask);
  const convertModalNarrow = useNarrowVisualViewport(!!convertModal);
  const assignTodoNarrow = useNarrowVisualViewport(!!assigningTodo);
  const phaseDeleteNarrow = useNarrowVisualViewport(!!phaseToDelete);
  const ganttPhaseEditNarrow = useNarrowVisualViewport(detailTab === "gantt" && !!editingPhaseId);
  const [showCreateSub, setShowCreateSub] = useState(false);
  const [subName, setSubName] = useState("");
  const [creatingSub, setCreatingSub] = useState(false);
  const [newTag, setNewTag] = useState("");

  const [accessPanel, setAccessPanel] = useState<ProjectAccessInfo | null>(null);
  const [roleDraft, setRoleDraft] = useState<Record<string, string>>({});
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessSaving, setAccessSaving] = useState(false);
  /** Collapsible: sous-projets, accès, pilotage, partage, jalons, champs perso. Default closed. */
  const [projectOrgOpen, setProjectOrgOpen] = useState(false);

  const [draggedTodoId, setDraggedTodoId] = useState<string | null>(null);
  const [boardDraggedId, setBoardDraggedId] = useState<string | null>(null);
  const steeringPanelRef = useRef<HTMLDivElement>(null);
  const ganttExportRef = useRef<HTMLDivElement>(null);
  const [exportingSteeringPdf, setExportingSteeringPdf] = useState(false);
  const [moveModal, setMoveModal] = useState<TaskMoveModalState | null>(null);

  const canManageProject = useMemo(() => {
    if (selectedProject.ownerUid === meUid) return true;
    const email = (user?.email ?? "").toLowerCase();
    if (selectedProject.teamId) {
      const team = teams.find((tm) => tm.id === selectedProject.teamId);
      if (team) {
        if (team.ownerUid === meUid) return true;
        const member = team.members.find((m) => m.email.toLowerCase() === email);
        if (member && (member.role === "co-owner" || member.role === "admin")) return true;
      }
    }
    return (
      accessPanel?.access.some(
        (e) => e.email.toLowerCase() === email && e.role === "admin",
      ) ?? false
    );
  }, [selectedProject.ownerUid, selectedProject.teamId, meUid, accessPanel, user?.email, teams]);

  const canEditProjectContent = useMemo(() => {
    if (selectedProject.ownerUid === meUid) return true;
    const email = (user?.email ?? "").toLowerCase();
    if (selectedProject.teamId) {
      const team = teams.find((tm) => tm.id === selectedProject.teamId);
      if (team) {
        if (team.ownerUid === meUid) return true;
        const member = team.members.find((m) => m.email.toLowerCase() === email);
        if (member && (member.role === "co-owner" || member.role === "admin")) return true;
      }
    }
    const entry = accessPanel?.access.find((e) => e.email.toLowerCase() === email);
    return entry?.role === "editor" || entry?.role === "admin";
  }, [selectedProject.ownerUid, selectedProject.teamId, meUid, accessPanel, user?.email, teams]);

  const refreshProjectMeta = useCallback(async () => {
    try {
      const fresh = await fetchProject(selectedProject.id);
      setSelectedProject(fresh);
      setProjects((prev) => prev.map((p) => (p.id === fresh.id ? fresh : p)));
    } catch {
      toast.error(t("toast.loadError"));
    }
  }, [selectedProject.id, setSelectedProject, setProjects, toast, t]);

  const projectsForMove = useMemo(() => [selectedProject], [selectedProject]);

  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const orderedPhases = useMemo(
    () => [...(selectedProject?.phases ?? [])].sort((a, b) => a.order - b.order),
    [selectedProject?.phases],
  );

  const tasksByPhase = useMemo(() => {
    const byOrderThenCreation = (a: Todo, b: Todo) => {
      const oa = a.sortOrder ?? Number.POSITIVE_INFINITY;
      const ob = b.sortOrder ?? Number.POSITIVE_INFINITY;
      if (oa !== ob) return oa - ob;
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
      return a.title.localeCompare(b.title, locale === "fr" ? "fr" : "en", { numeric: true, sensitivity: "base" });
    };
    const map = new Map<string | "__none__", Todo[]>();
    map.set("__none__", []);
    for (const p of orderedPhases) map.set(p.id, []);
    for (const td of projectTodos) {
      const key = td.phaseId && map.has(td.phaseId) ? td.phaseId : "__none__";
      map.get(key)!.push(td);
    }
    for (const [, list] of map) {
      list.sort(byOrderThenCreation);
    }
    return map;
  }, [orderedPhases, projectTodos, locale]);

  const handleExportSteeringPdf = useCallback(async () => {
    const steeringEl = steeringPanelRef.current;
    if (!steeringEl) return;
    setExportingSteeringPdf(true);
    const prevSteeringBg = steeringEl.style.backgroundColor;
    const prevSteeringColor = steeringEl.style.color;
    try {
      const hideEls = steeringEl.querySelectorAll("[data-export-hide]");
      hideEls.forEach((el) => { (el as HTMLElement).style.visibility = "hidden"; });
      steeringEl.style.backgroundColor = "#ffffff";
      steeringEl.style.color = "#18181b";

      const snap = computeProjectSteering(selectedProject, projectTodos);
      const steeringPng = await captureElementToPng(steeringEl);

      hideEls.forEach((el) => { (el as HTMLElement).style.visibility = ""; });
      steeringEl.style.backgroundColor = prevSteeringBg;
      steeringEl.style.color = prevSteeringColor;

      let ganttPng: string | null = null;
      if (hasGanttExportData(projectTodos) && ganttExportRef.current) {
        ganttPng = await captureElementToPng(ganttExportRef.current);
      }

      await downloadSteeringPdf({
        projectName: selectedProject.name,
        locale,
        generatedAt: snap.generatedAt,
        steeringPng,
        ganttPng,
        ganttTitle: t("gantt.title"),
        noGanttMessage: t("projects.steeringExportPdfNoGantt"),
      });
    } catch (e) {
      steeringEl.style.backgroundColor = prevSteeringBg;
      steeringEl.style.color = prevSteeringColor;
      steeringEl.querySelectorAll("[data-export-hide]").forEach((el) => {
        (el as HTMLElement).style.visibility = "";
      });
      toast.error(e instanceof Error ? e.message : t("toast.steeringPdfError"));
    } finally {
      setExportingSteeringPdf(false);
    }
  }, [selectedProject, projectTodos, locale, t, toast]);

  const handleCommitteePack = useCallback(async () => {
    setCommitteePackBusy(true);
    try {
      const snap = computeProjectSteering(selectedProject, projectTodos);
      const csv = steeringSnapshotToCsv(selectedProject.name, snap);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = selectedProject.name.replace(/[^a-z0-9]+/gi, "-").substring(0, 40);
      const day = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `wroket-committee-${slug}-${day}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      await handleExportSteeringPdf();
      const pin = {
        at: snap.generatedAt,
        health: snap.health,
        completionRatio: snap.completionRatio,
      };
      localStorage.setItem(`wroket.steeringBaseline.${selectedProject.id}`, JSON.stringify(pin));
      setBaselineSnap(pin);
      toast.success(t("projects.baselinePinned"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
    } finally {
      setCommitteePackBusy(false);
    }
  }, [selectedProject, projectTodos, handleExportSteeringPdf, toast, t]);

  const subtasksByParent = useMemo(() => {
    const byOrderThenCreation = (a: Todo, b: Todo) => {
      const oa = a.sortOrder ?? Number.POSITIVE_INFINITY;
      const ob = b.sortOrder ?? Number.POSITIVE_INFINITY;
      if (oa !== ob) return oa - ob;
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
      return a.title.localeCompare(b.title, locale === "fr" ? "fr" : "en", { numeric: true, sensitivity: "base" });
    };
    const map: Record<string, Todo[]> = {};
    for (const td of projectTodos) {
      if (td.parentId) (map[td.parentId] ??= []).push(td);
    }
    for (const key of Object.keys(map)) {
      map[key].sort(byOrderThenCreation);
    }
    return map;
  }, [projectTodos, locale]);
  const getSubtasks = (parentId: string) => subtasksByParent[parentId] ?? [];

  const timeByPhase = useMemo(() => {
    const effortDefaults = user?.effortMinutes ?? { light: 15, medium: 30, heavy: 60 };
    const resolveMinutes = (td: Todo): number =>
      td.estimatedMinutes ?? effortDefaults[td.effort ?? "medium"] ?? 30;
    const map = new Map<string, number>();
    let total = 0;
    for (const td of projectTodos) {
      if (td.parentId) continue;
      const mins = resolveMinutes(td);
      total += mins;
      const key = td.phaseId ?? "__none__";
      map.set(key, (map.get(key) ?? 0) + mins);
    }
    return { byPhase: map, total };
  }, [projectTodos, user?.effortMinutes]);

  const completionStats = useMemo(() => {
    const parents = projectTodos.filter((td) => !td.parentId);
    const total = parents.length;
    const done = parents.filter((td) => td.status !== "active").length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [projectTodos]);

  const draggedTodo = useMemo(
    () => (draggedTodoId ? projectTodos.find((t) => t.id === draggedTodoId) ?? null : null),
    [draggedTodoId, projectTodos],
  );

  const boardDraggedTodo = useMemo(
    () => (boardDraggedId ? projectTodos.find((t) => t.id === boardDraggedId) ?? null : null),
    [boardDraggedId, projectTodos],
  );

  const subProjects = useMemo(
    () => projects.filter((p) => p.parentProjectId === selectedProject.id),
    [projects, selectedProject.id],
  );

  const parentProject = useMemo(
    () => selectedProject.parentProjectId ? projects.find((p) => p.id === selectedProject.parentProjectId) ?? null : null,
    [projects, selectedProject.parentProjectId],
  );

  const refreshProject = async (id: string) => {
    try {
      const [proj, todos] = await Promise.all([fetchProject(id), getProjectTodos(id)]);
      setSelectedProject(proj);
      setProjectTodos(todos);
      setProjects((prev) => prev.map((p) => (p.id === proj.id ? proj : p)));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleSelectProject = async (project: Project) => {
    setSelectedProject(project);
    setEditing(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set("project", project.id);
    if (!params.get("tab")) params.set("tab", "pilotage");
    router.replace(`/projects?${params.toString()}`, { scroll: false });
    setDetailTabState(parseDetailTab(params.get("tab")) ?? "pilotage");
    try {
      const [freshProj, todos] = await Promise.all([fetchProject(project.id), getProjectTodos(project.id)]);
      setSelectedProject(freshProj);
      setProjectTodos(todos);
    } catch { setProjectTodos([]); }
  };

  const handleSaveEdit = async () => {
    if (!editName.trim()) return;
    try {
      const updated = await updateProject(selectedProject.id, { name: editName.trim(), description: editDesc.trim() });
      setSelectedProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setEditing(false);
      toast.success(t("toast.taskUpdated"));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleArchiveRestore = async (project: Project) => {
    const newStatus = project.status === "active" ? "archived" : "active";
    try {
      const updated = await updateProject(project.id, { status: newStatus });
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      if (selectedProject.id === updated.id) setSelectedProject(updated);
      await refreshProject(project.id);
      onTaskImportSuccess?.();
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleAddPhase = async () => {
    if (!newPhaseName.trim()) return;
    try {
      await createPhase(selectedProject.id, {
        name: newPhaseName.trim(),
        startDate: newPhaseStart || null,
        endDate: newPhaseEnd || null,
      });
      await refreshProject(selectedProject.id);
      setNewPhaseName("");
      setNewPhaseStart("");
      setNewPhaseEnd("");
      setShowAddPhase(false);
      toast.success(t("toast.taskUpdated"));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleSavePhase = async () => {
    if (!editingPhaseId || !editPhaseName.trim()) return;
    try {
      await updatePhaseApi(selectedProject.id, editingPhaseId, {
        name: editPhaseName.trim(),
        startDate: editPhaseStart || null,
        endDate: editPhaseEnd || null,
      });
      await refreshProject(selectedProject.id);
      setEditingPhaseId(null);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleDeletePhase = (phaseId: string) => {
    const phaseName = orderedPhases.find(p => p.id === phaseId)?.name ?? "";
    setPhaseToDelete({ id: phaseId, name: phaseName });
  };

  const executeDeletePhase = async (mode: "move" | "delete") => {
    if (!phaseToDelete) return;
    const { id: phaseId } = phaseToDelete;
    setPhaseToDelete(null);
    try {
      const tasksInPhase = projectTodos.filter((td) => td.phaseId === phaseId);
      if (mode === "move") {
        await Promise.all(tasksInPhase.map((task) => updateTodo(task.id, { phaseId: null })));
      } else {
        await Promise.all(tasksInPhase.map((task) => apiDeleteTodo(task.id)));
      }
      await deletePhaseApi(selectedProject.id, phaseId);
      await refreshProject(selectedProject.id);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const onMoveSuccess = useCallback((updated: Todo, reorderIds?: string[]) => {
    setProjectTodos((prev) => {
      const result = prev.map((td) => (td.id === updated.id ? updated : td));
      if (reorderIds) {
        for (let i = 0; i < reorderIds.length; i++) {
          const idx = result.findIndex((t) => t.id === reorderIds[i]);
          if (idx !== -1) result[idx] = { ...result[idx], sortOrder: i };
        }
      }
      return result;
    });
    broadcastResourceChange("projects");
    broadcastResourceChange("todos");
  }, [setProjectTodos]);

  const retryTaskMove = useCallback(async (
    taskId: string,
    payload: MoveTodoPayload,
    opts?: { skipPrecheck?: boolean; variant?: "light" | "dates" },
  ) => {
    const todo = projectTodos.find((t) => t.id === taskId);
    if (!todo) return;
    await executeTaskMove({
      taskId,
      payload,
      todo,
      projects: projectsForMove,
      variant: opts?.variant ?? "light",
      skipPrecheck: opts?.skipPrecheck,
      onSuccess: (u) => onMoveSuccess(u, payload.reorderIds),
      onError: (msg) => toast.error(msg),
      setModal: setMoveModal,
      retry: (id, p, o) => retryTaskMove(id, p, o),
    });
  }, [projectTodos, projectsForMove, onMoveSuccess, toast]);

  const runPhaseTaskMove = useCallback((
    taskId: string,
    newPhaseId: string | null,
    insertIndex: number,
    variant: "light" | "dates" = "light",
  ) => {
    const targetKey = newPhaseId ?? "__none__";
    const reorderIds = computePhaseReorderIds(tasksByPhase, targetKey, taskId, insertIndex);
    void retryTaskMove(taskId, {
      phaseId: newPhaseId,
      sortOrder: insertIndex,
      reorderIds,
      strategy: "default",
    }, { variant });
  }, [tasksByPhase, retryTaskMove]);

  const runDateTaskMove = useCallback((
    taskId: string,
    startDate: string | null,
    deadline: string | null,
    strategy: MoveTodoStrategy = "default",
  ) => {
    void retryTaskMove(taskId, { startDate, deadline, strategy }, { variant: "dates", skipPrecheck: strategy !== "default" });
  }, [retryTaskMove]);

  const openPhaseEdit = useCallback((phase: ProjectPhase) => {
    setEditingPhaseId(phase.id);
    setEditPhaseName(phase.name);
    setEditPhaseStart(phase.startDate ?? "");
    setEditPhaseEnd(phase.endDate ?? "");
  }, []);

  const runPhaseDateChange = useCallback(async (
    phaseId: string,
    startDate: string | null,
    endDate: string | null,
  ) => {
    try {
      await updatePhaseApi(selectedProject.id, phaseId, { startDate, endDate });
      await refreshProject(selectedProject.id);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  }, [selectedProject.id, refreshProject, toast]);

  const findPhaseForTask = useCallback((taskId: string): string => {
    for (const [phaseId, tasks] of tasksByPhase) {
      if (tasks.some((t) => t.id === taskId)) return phaseId as string;
    }
    return "__none__";
  }, [tasksByPhase]);

  const handleMoveTaskToPhase = useCallback((taskId: string, phaseId: string | null) => {
    const targetKey = phaseId ?? "__none__";
    const insertIndex = (tasksByPhase.get(targetKey) ?? []).filter((td) => !td.parentId).length;
    runPhaseTaskMove(taskId, phaseId, insertIndex);
  }, [tasksByPhase, runPhaseTaskMove]);

  const handleKanbanDragStart = useCallback((event: DragStartEvent) => {
    setDraggedTodoId(String(event.active.id));
  }, []);

  const handleKanbanDragEnd = useCallback(async (event: DragEndEvent) => {
    if (!canEditProjectContent) return;
    setDraggedTodoId(null);
    const { active, over } = event;
    if (!over) return;

    const isPhaseDrag = active.data?.current?.type === "phase";
    if (isPhaseDrag) {
      const activeId = String(active.id);
      const overId = String(over.id);
      if (activeId === overId) return;
      const oldIdx = orderedPhases.findIndex((p) => p.id === activeId);
      const newIdx = orderedPhases.findIndex((p) => p.id === overId);
      if (oldIdx === -1 || newIdx === -1) return;
      const reordered = arrayMove(orderedPhases, oldIdx, newIdx);
      setSelectedProject({ ...selectedProject, phases: reordered.map((p, i) => ({ ...p, order: i })) });
      try {
        await Promise.all(reordered.map((p, i) => updatePhaseApi(selectedProject.id, p.id, { order: i })));
      } catch (err) {
        toast.error(formatUserFacingError(err, "toast.genericError"));
        const fresh = await fetchProject(selectedProject.id);
        setSelectedProject(fresh);
      }
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const sourcePhase = findPhaseForTask(activeId);
    const allPhaseIds = [...orderedPhases.map((p) => p.id), "__none__"];
    const isOverAPhase = allPhaseIds.includes(overId);
    const targetPhase = isOverAPhase ? overId : findPhaseForTask(overId);

    if (sourcePhase === targetPhase && !isOverAPhase) {
      const phaseTasks = (tasksByPhase.get(sourcePhase) ?? []).filter((td) => !td.parentId);
      const oldIndex = phaseTasks.findIndex((t) => t.id === activeId);
      const newIndex = phaseTasks.findIndex((t) => t.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;
      runPhaseTaskMove(activeId, sourcePhase === "__none__" ? null : sourcePhase, newIndex);
    } else {
      const newPhaseId = targetPhase === "__none__" ? null : targetPhase;
      const targetTasks = (tasksByPhase.get(targetPhase) ?? []).filter((td) => !td.parentId);
      let insertIndex = targetTasks.length;
      if (!isOverAPhase) {
        const overIndex = targetTasks.findIndex((t) => t.id === overId);
        if (overIndex !== -1) insertIndex = overIndex;
      }
      runPhaseTaskMove(activeId, newPhaseId, insertIndex);
    }
  }, [findPhaseForTask, orderedPhases, tasksByPhase, runPhaseTaskMove, selectedProject, setSelectedProject, toast]);

  const handleBoardDragStart = useCallback((event: DragStartEvent) => {
    setBoardDraggedId(String(event.active.id));
  }, []);

  const handleBoardDragEnd = useCallback(async (event: DragEndEvent) => {
    if (!canEditProjectContent) return;
    setBoardDraggedId(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    if (active.data?.current?.type === "phase") {
      const oldIdx = orderedPhases.findIndex((p) => p.id === activeId);
      const newIdx = orderedPhases.findIndex((p) => p.id === overId);
      if (oldIdx === -1 || newIdx === -1) return;
      const reordered = arrayMove(orderedPhases, oldIdx, newIdx);
      setSelectedProject({ ...selectedProject, phases: reordered.map((p, i) => ({ ...p, order: i })) });
      try {
        await Promise.all(reordered.map((p, i) => updatePhaseApi(selectedProject.id, p.id, { order: i })));
      } catch (err) {
        toast.error(formatUserFacingError(err, "toast.genericError"));
        const fresh = await fetchProject(selectedProject.id);
        setSelectedProject(fresh);
      }
      return;
    }

    const activeTodo = projectTodos.find((td) => td.id === activeId);
    const activeParentId =
      (active.data?.current?.parentId as string | undefined) ?? activeTodo?.parentId ?? undefined;
    if (active.data?.current?.type === "subtask" || activeParentId) {
      const parentId = activeParentId ?? activeTodo?.parentId;
      if (!parentId) {
        toast.error(t("subtask.dndKeepUnderParent"));
        return;
      }
      const overTodo = projectTodos.find((td) => td.id === overId);
      const overParentId =
        (over.data?.current?.parentId as string | undefined) ?? overTodo?.parentId ?? undefined;
      if (!overTodo || overParentId !== parentId) {
        toast.error(t("subtask.dndKeepUnderParent"));
        return;
      }
      const siblings = getSubtasks(parentId);
      const oldIndex = siblings.findIndex((td) => td.id === activeId);
      const newIndex = siblings.findIndex((td) => td.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;
      const orderedIds = arrayMove(siblings, oldIndex, newIndex).map((td) => td.id);
      setProjectTodos((prev) => {
        const updated = [...prev];
        orderedIds.forEach((id, idx) => {
          const i = updated.findIndex((td) => td.id === id);
          if (i !== -1) updated[i] = { ...updated[i], sortOrder: idx };
        });
        return updated;
      });
      try {
        await reorderTodosApi(orderedIds);
      } catch (err) {
        toast.error(formatUserFacingError(err, "toast.genericError"));
      }
      return;
    }

    const sourcePhase = findPhaseForTask(activeId);

    const allPhaseIds = [...orderedPhases.map((p) => p.id), "__none__"];
    const isOverAPhase = allPhaseIds.includes(overId);
    const targetPhase = isOverAPhase ? overId : findPhaseForTask(overId);

    if (sourcePhase === targetPhase && !isOverAPhase) {
      const phaseTasks = (tasksByPhase.get(sourcePhase) ?? []).filter((td) => !td.parentId);
      const oldIndex = phaseTasks.findIndex((t) => t.id === activeId);
      const newIndex = phaseTasks.findIndex((t) => t.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;
      runPhaseTaskMove(activeId, sourcePhase === "__none__" ? null : sourcePhase, newIndex);
    } else {
      const newPhaseId = targetPhase === "__none__" ? null : targetPhase;
      const targetTasks = (tasksByPhase.get(targetPhase) ?? []).filter((td) => !td.parentId);
      let insertIndex = targetTasks.length;
      if (!isOverAPhase) {
        const overIndex = targetTasks.findIndex((t) => t.id === overId);
        if (overIndex !== -1) insertIndex = overIndex;
      }
      runPhaseTaskMove(activeId, newPhaseId, insertIndex);
    }
  }, [findPhaseForTask, orderedPhases, tasksByPhase, runPhaseTaskMove, selectedProject, setSelectedProject, toast, canEditProjectContent, projectTodos, getSubtasks, t]);

  const openEdit = (todo: Todo) => {
    setEditingTodo(todo);
    setEditForm({
      title: todo.title,
      priority: todo.priority,
      effort: todo.effort ?? "medium",
      startDate: todo.startDate ?? "",
      deadline: todo.deadline ?? "",
      assignedTo: todo.assignedTo ?? null,
      estimatedMinutes: todo.estimatedMinutes ?? null,
      tags: todo.tags ?? [],
      recurrence: todo.recurrence ?? null,
      projectId: todo.projectId ?? null,
      blockedByTodoIds: todo.blockedByTodoIds ?? [],
    });
    setEditAssignEmail("");
    setEditAssignedUser(null);
    setEditAssignError(null);
    if (todo.assignedTo && !cacheRef.current[todo.assignedTo]) {
      resolveUser(todo.assignedTo);
    }
  };

  const openTodoFromSteering = useCallback(
    (todoId: string) => {
      const todo = projectTodos.find((td) => td.id === todoId);
      if (todo) openEdit(todo);
    },
    [projectTodos],
  );

  const onEditAutoSaved = useCallback(
    (updated: Todo) => {
      setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
      setEditingTodo(updated);
    },
    [setProjectTodos],
  );

  const { saving: editAutoSaving, syncBaseline, flush } = useTaskEditAutoSave({
    editingTodo,
    editForm,
    onSaved: onEditAutoSaved,
    onError: (msg) => toast.error(msg),
  });

  const closeTaskEditModal = useCallback(async () => {
    await flush();
    setEditingTodo(null);
  }, [flush]);

  const persistTaskTags = async (tags: string[]) => {
    if (!editingTodo) return;
    const updated = await updateTodo(editingTodo.id, { tags });
    setEditForm((f) => ({ ...f, tags: updated.tags ?? tags }));
    setEditingTodo(updated);
    setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
    syncBaseline();
  };

  const handleEditAssignLookup = async (email: string) => {
    setEditAssignEmail(email);
    setEditAssignError(null);
    if (!email.includes("@") || email.length < 5) {
      setEditAssignedUser(null);
      return;
    }
    try {
      const found = await lookupUser(email);
      if (found) {
        setEditAssignedUser(found);
        setEditAssignError(null);
        setEditForm((f) => ({ ...f, assignedTo: found.uid }));
      } else {
        setEditAssignedUser(null);
        setEditAssignError(t("assign.userNotFound"));
      }
    } catch {
      setEditAssignedUser(null);
    }
  };

  const openAssignModal = (todo: Todo) => {
    setAssigningTodo(todo);
    setAssignEmail("");
    setAssignedUser(null);
    setAssignError(null);
  };

  const handleAssignLookup = async (email: string) => {
    setAssignEmail(email);
    setAssignError(null);
    if (!email.includes("@") || email.length < 5) {
      setAssignedUser(null);
      return;
    }
    try {
      const found = await lookupUser(email);
      if (found) {
        setAssignedUser(found);
        setAssignError(null);
      } else {
        setAssignedUser(null);
        setAssignError(t("assign.userNotFound"));
      }
    } catch {
      setAssignedUser(null);
    }
  };

  const handleAssignSubmit = async () => {
    if (!assigningTodo || !assignedUser || assignSubmitting) return;
    setAssignSubmitting(true);
    try {
      const updated = await updateTodo(assigningTodo.id, { assignedTo: assignedUser.uid });
      setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
      setAssigningTodo(null);
      setAssignEmail("");
      setAssignedUser(null);
      setAssignError(null);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      setAssignSubmitting(false);
    }
  };

  const openSubtaskModal = (todo: Todo) => setSubtaskParent(todo);

  const handleCreateSubtask = async (data: { title: string; priority: Priority; effort: Effort; startDate: string; deadline: string }) => {
    if (!subtaskParent || subtaskCreateInFlightRef.current) return;
    subtaskCreateInFlightRef.current = true;
    setSubtaskSubmitting(true);
    const clientId = newClientEntityId();
    try {
      const todo = await createTodo({
        id: clientId,
        title: data.title,
        priority: data.priority,
        effort: data.effort,
        startDate: data.startDate || null,
        deadline: data.deadline || null,
        parentId: subtaskParent.id,
        projectId: selectedProject.id,
        phaseId: subtaskParent.phaseId ?? null,
      });
      setProjectTodos((prev) => [...prev, todo]);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      subtaskCreateInFlightRef.current = false;
      setSubtaskSubmitting(false);
    }
  };

  const handleNewTaskAssignInput = (email: string) => {
    setNewTaskAssignEmail(email);
    setNewTaskAssignError(null);
    clearTimeout(newTaskAssignTimer.current);
    if (!email.includes("@") || email.length < 5) {
      setNewTaskAssignedUser(null);
      return;
    }
    newTaskAssignTimer.current = setTimeout(async () => {
      try {
        const u = await lookupUser(email);
        if (u) { setNewTaskAssignedUser(u); setNewTaskAssignError(null); }
        else { setNewTaskAssignedUser(null); setNewTaskAssignError(t("assign.userNotFound")); }
      } catch { setNewTaskAssignedUser(null); }
    }, 300);
  };

  const handleAddTask = async (phaseIdOverride?: string | null) => {
    if (addTaskInFlightRef.current || !newTaskTitle.trim()) return;
    if (personalTaskCreateBlocked(user, selectedProject.id, projects)) {
      toast.error(t("quota.free.taskLimitHint"));
      return;
    }
    addTaskInFlightRef.current = true;
    setAddingTask(true);
    const clientId = newClientEntityId();
    const phaseId = phaseIdOverride !== undefined ? phaseIdOverride : addTaskPhaseId;
    try {
      const todo = await createTodo({
        id: clientId,
        title: newTaskTitle.trim(),
        priority: newTaskPriority,
        effort: newTaskEffort,
        startDate: newTaskStartDate || null,
        deadline: newTaskDeadline || null,
        projectId: selectedProject.id,
        phaseId,
        assignedTo: newTaskAssignedUser?.uid ?? null,
      });
      setProjectTodos((prev) => [...prev, todo]);
      setNewTaskTitle("");
      setNewTaskPriority("medium");
      setNewTaskEffort("medium");
      setNewTaskStartDate("");
      setNewTaskDeadline("");
      setNewTaskAssignEmail("");
      setNewTaskAssignedUser(null);
      setNewTaskAssignError(null);
      setShowAddTask(false);
      setAddTaskPhaseId(null);
      setInlineAddPhaseId(null);
      setAddTaskMoreOpen(false);
      toast.success(t("uiV2.taskCreated"));
      trackFunnelEvent("project_task_created", { todoId: todo.id, source: "project" });
      setSchedulePromptId(todo.id);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      addTaskInFlightRef.current = false;
      setAddingTask(false);
    }
  };

  const openConvertPhase = (phaseId: string) => {
    const ph = selectedProject.phases.find((p) => p.id === phaseId);
    if (!ph) return;
    setConvertModal({ phaseId, phaseName: ph.name });
    setConvertSubName(ph.name);
    setConvertStep(1);
    setConvertTaskMode("flat");
    setConvertSubtaskMode("in_phase");
  };

  const runConvertPhaseToSubproject = async () => {
    if (!convertModal) return;
    setConvertSubmitting(true);
    try {
      const result = await convertPhaseToSubproject(selectedProject.id, convertModal.phaseId, {
        name: convertSubName.trim() || undefined,
        taskMode: convertTaskMode,
        subtaskMode: convertSubtaskMode,
      });
      setProjects((prev) => {
        const rest = prev.filter((p) => p.id !== result.subProject.id);
        return [result.subProject, ...rest];
      });
      setSelectedProject(result.parentProject);
      const todos = await getProjectTodos(result.parentProject.id);
      setProjectTodos(todos);
      await loadProjects();
      setConvertModal(null);
      toast.success(t("projects.convertSuccess"));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      setConvertSubmitting(false);
    }
  };

  const runMergeSubproject = async (sub: Project) => {
    if (!window.confirm(t("projects.mergeSubConfirm"))) return;
    setMergingSubId(sub.id);
    try {
      const result = await convertSubprojectToPhase(selectedProject.id, sub.id, {});
      setSelectedProject(result.parentProject);
      setProjects((prev) => prev.filter((p) => p.id !== sub.id));
      const todos = await getProjectTodos(result.parentProject.id);
      setProjectTodos(todos);
      await loadProjects();
      toast.success(t("projects.mergeSubSuccess"));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      setMergingSubId(null);
    }
  };

  const handleUnlinkTask = async (todo: Todo) => {
    try {
      await updateTodo(todo.id, { projectId: null, phaseId: null });
      setProjectTodos((prev) => prev.filter((td) => td.id !== todo.id));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleTaskStatusChange = async (todo: Todo, status: TodoStatus) => {
    try {
      const result = await updateTodoApi(todo.id, { status });
      if (!result.ok) {
        if (result.status === 422 && result.code === "TASK_BLOCKED_BY_ACTIVE") {
          const blockers = (result.details?.blockers as TaskBlockerInfo[] | undefined) ?? [];
          setBlockedModal({ taskTitle: todo.title, blockers });
          return;
        }
        toast.error(result.message);
        return;
      }
      setProjectTodos((prev) => prev.map((td) => (td.id === result.todo.id ? result.todo : td)));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const taskHasActiveBlockers = useCallback((todo: Todo) => {
    const byId = new Map(projectTodos.map((t) => [t.id, t]));
    return (todo.blockedByTodoIds ?? []).some((id) => {
      const b = byId.get(id);
      return b && b.status === "active";
    });
  }, [projectTodos]);

  const handleScheduleUpdate = useCallback((updated: Todo) => {
    setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
  }, [setProjectTodos]);

  const handleNoteAction = useCallback(async (todo: Todo) => {
    if (noteActionInFlight.current === todo.id) return;
    noteActionInFlight.current = todo.id;
    try {
      const knownId = todoNoteIds[todo.id];
      let note = knownId ? await getNoteApi(knownId).catch(() => null) : null;
      if (!note) {
        const linked = await getNotesByTodo(todo.id).catch(() => [] as Note[]);
        note = linked.reduce<Note | null>(
          (best, n) => (!best || n.createdAt < best.createdAt || (n.createdAt === best.createdAt && n.id < best.id) ? n : best),
          null,
        );
      }
      if (!note) {
        note = await createNoteApi({
          title: todo.title,
          content: "",
          todoId: todo.id,
          projectId: todo.projectId ?? undefined,
        });
        toast.success(t("notes.noteCreated"));
      }
      setTodoNoteIds((prev) => ({ ...prev, [todo.id]: note!.id }));
      setTaskNoteModal({ note, taskTitle: todo.title, todo });
    } catch {
      toast.error(t("toast.noteCreateError") as string);
    } finally {
      noteActionInFlight.current = null;
    }
  }, [todoNoteIds, toast, t]);

  const handleAcceptDeclineTask = async (todo: Todo, assignmentStatus: "accepted" | "declined") => {
    try {
      if (editingTodo?.id === todo.id) await flush();
      const updated = await updateTodo(todo.id, { assignmentStatus });
      setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
      if (editingTodo?.id === todo.id) setEditingTodo(null);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const [taskToDelete, setTaskToDelete] = useState<Todo | null>(null);

  const handleDeleteTask = (todo: Todo) => {
    setTaskToDelete(todo);
  };

  const executeDeleteTask = async (mode: "promote" | "deleteAll") => {
    if (!taskToDelete) return;
    const todo = taskToDelete;
    setTaskToDelete(null);
    const subs = getSubtasks(todo.id);
    const ids = affectedIdsForDelete(todo, subs, mode);
    let snap: Todo[] = [];
    let rollback = () => {};
    await runOptimisticTaskDelete({
      applyOptimistic: () => {
        setProjectTodos((prev) => {
          snap = snapshotAffectedTodos(prev, ids);
          return applyOptimisticDeleteToList(prev, todo, subs, mode);
        });
        rollback = () => setProjectTodos((prev) => restoreTodosInList(prev, snap));
      },
      rollback: () => rollback(),
      deleteOnServer: async () => {
        if (subs.length > 0) {
          if (mode === "promote") {
            const promoted = await Promise.all(subs.map((s) => updateTodo(s.id, { parentId: null })));
            setProjectTodos((prev) =>
              prev.map((td) => promoted.find((u) => u.id === td.id) ?? td),
            );
          } else {
            const deleted = await Promise.all(subs.map((s) => apiDeleteTodo(s.id)));
            setProjectTodos((prev) =>
              prev.map((td) => deleted.find((u) => u.id === td.id) ?? td),
            );
          }
        }
        const updated = await apiDeleteTodo(todo.id);
        setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
      },
      toast,
      inProgressMessage: t("toast.deleteInProgress"),
      errorMessage: t("toast.deleteError"),
    });
  };

  const handlePromoteSubtask = async (sub: Todo) => {
    try {
      const updated = await updateTodo(sub.id, { parentId: null });
      setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleReorderSubtasks = async (orderedIds: string[]) => {
    setProjectTodos((prev) => {
      const updated = [...prev];
      orderedIds.forEach((id, idx) => {
        const i = updated.findIndex((td) => td.id === id);
        if (i !== -1) updated[i] = { ...updated[i], sortOrder: idx };
      });
      return updated;
    });
    try {
      await reorderTodosApi(orderedIds);
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleCreateSubProject = async () => {
    if (!subName.trim()) return;
    if (!selectedProject.teamId && personalProjectsCreateBlocked(user)) {
      toast.error(t("quota.free.projectLimitHint"));
      return;
    }
    setCreatingSub(true);
    try {
      const sub = await createProject({ name: subName.trim(), teamId: selectedProject.teamId, parentProjectId: selectedProject.id });
      setProjects((prev) => [sub, ...prev]);
      setSubName("");
      setShowCreateSub(false);
      toast.success(t("projects.addSubProject"));
      void refresh();
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      setCreatingSub(false);
    }
  };

  const handleSaveProjectAccess = async () => {
    if (!accessPanel?.canManage || !selectedProject.teamId) return;
    const next: ProjectAccessEntry[] = [];
    for (const email of accessPanel.roster) {
      const r = roleDraft[email];
      if (r === "viewer" || r === "editor" || r === "admin") {
        next.push({ email, role: r });
      }
    }
    if (!next.some((e) => e.role === "admin")) {
      toast.error(t("projects.accessAtLeastOneAdmin"));
      return;
    }
    setAccessSaving(true);
    try {
      const updated = await putProjectAccess(selectedProject.id, next);
      setSelectedProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      const info = await getProjectAccess(selectedProject.id);
      setAccessPanel(info);
      const draft: Record<string, string> = {};
      for (const em of info.roster) {
        const row = info.access.find((a) => a.email === em);
        draft[em] = row?.role ?? "";
      }
      setRoleDraft(draft);
      toast.success(t("projects.accessSaved"));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally {
      setAccessSaving(false);
    }
  };

  const handleAddTag = async () => {
    if (!newTag.trim()) return;
    const tag = newTag.trim();
    const current = selectedProject.tags ?? [];
    if (current.includes(tag)) { setNewTag(""); return; }
    try {
      const updated = await updateProject(selectedProject.id, { tags: [...current, tag] });
      setSelectedProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNewTag("");
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const handleRemoveTag = async (tag: string) => {
    const current = selectedProject.tags ?? [];
    try {
      const updated = await updateProject(selectedProject.id, { tags: current.filter((t) => t !== tag) });
      setSelectedProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    }
  };

  const teamName = (teamId: string | null) => {
    if (!teamId) return t("projects.personal");
    return teams.find((tm) => tm.id === teamId)?.name ?? t("projects.personal");
  };

  /* ─── Render helpers ─── */

  const renderTaskRow = (todo: Todo, numbering?: string) => {
    const dl = deadlineLabel(todo.deadline, t);
    const effortBadge = EFFORT_BADGES[todo.effort ?? "medium"];
    const subtaskCount = getSubtasks(todo.id).length;
    const isParent = !todo.parentId;

    return (
      <div key={todo.id} className="min-w-0 max-lg:overflow-x-auto">
      <div
        className={`flex items-center gap-2 px-3 py-2 rounded border border-zinc-100 dark:border-slate-800 bg-white dark:bg-slate-900 hover:shadow-sm transition-all group/task select-none max-lg:w-max max-lg:min-w-full ${todo.status !== "active" ? "opacity-50" : ""}`}
        onClick={(e) => { e.preventDefault(); openEdit(todo); }}
      >
        {numbering && (
          <span className="text-[10px] font-mono font-semibold text-zinc-400 dark:text-slate-500 shrink-0 w-8 text-right">{numbering}</span>
        )}
        {todo.status === "active" ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); handleTaskStatusChange(todo, "completed"); }} className="w-5 h-5 rounded border border-zinc-300 dark:border-slate-600 flex items-center justify-center text-zinc-400 hover:border-green-500 hover:text-green-500 transition-colors shrink-0">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
          </button>
        ) : todo.status === "completed" ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); handleTaskStatusChange(todo, "active"); }} className="w-5 h-5 rounded bg-green-500 border border-green-500 flex items-center justify-center text-white shrink-0">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
          </button>
        ) : (
          <button type="button" onClick={(e) => { e.stopPropagation(); handleTaskStatusChange(todo, "active"); }} className="w-5 h-5 rounded border border-zinc-300 dark:border-slate-600 flex items-center justify-center text-zinc-400 hover:border-blue-500 hover:text-blue-500 transition-colors shrink-0">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          </button>
        )}

        {isParent && (
          <button type="button" onClick={(e) => { e.stopPropagation(); openSubtaskModal(todo); }} className="text-zinc-400 dark:text-slate-500 hover:text-blue-500 transition-colors shrink-0" title={t("subtask.add")}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
          </button>
        )}

        <span className={`flex-1 text-sm truncate ${todo.status === "completed" ? "line-through text-zinc-400 dark:text-slate-500" : "text-zinc-800 dark:text-slate-200"}`}>
          {taskHasActiveBlockers(todo) && (
            <span className="mr-1 text-amber-500" title={t("dependencies.blockedBadge")}>⛔</span>
          )}
          {displayTodoTitle(todo.title, t("todos.untitled"))}
          {subtaskCount > 0 && (
            <span className="ml-1.5 text-[10px] font-medium text-blue-500 bg-blue-50 dark:bg-blue-950/40 px-1 py-0.5 rounded">{subtaskCount} ↳</span>
          )}
        </span>

        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${PRIORITY_BADGES[todo.priority].cls}`}>
          {t(`priority.${todo.priority}`)}
        </span>
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${effortBadge.cls}`}>
          {t(effortBadge.tKey)}
        </span>

        {dl && <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${dl.cls}`}>{dl.text}</span>}
        {todo.deadline && !dl && <span className="text-[10px] text-zinc-400 dark:text-slate-500 shrink-0">{todo.deadline}</span>}

        {todo.estimatedMinutes != null && todo.estimatedMinutes > 0 && (
          <span className="text-[10px] font-medium text-zinc-400 dark:text-slate-500 shrink-0">⏱ {formatMins(todo.estimatedMinutes)}</span>
        )}

        <CommentHoverIcon todoId={todo.id} commentCount={commentCounts[todo.id] ?? 0} />

        {isParent && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); openAssignModal(todo); }}
            title={t("assign.label")}
            aria-label={t("assign.label")}
            className="w-5 h-5 rounded flex items-center justify-center shrink-0 transition-colors border border-transparent text-zinc-300 dark:text-slate-600 hover:text-cyan-500 dark:hover:text-cyan-400"
          >
            <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); openEdit(todo); }}
          title={t("a11y.taskAttachments")}
          aria-label={t("a11y.taskAttachments")}
          className="w-5 h-5 rounded flex items-center justify-center shrink-0 transition-colors border border-transparent text-zinc-300 dark:text-slate-600 hover:text-amber-600 dark:hover:text-amber-400"
        >
          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
        </button>

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); handleNoteAction(todo); }}
          title={todoNoteIds[todo.id] ? t("notes.openLinkedNote") : t("notes.createFromTask")}
          className={`w-5 h-5 rounded flex items-center justify-center shrink-0 transition-colors ${
            todoNoteIds[todo.id]
              ? "text-indigo-500 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700"
              : "text-zinc-300 dark:text-slate-600 hover:text-indigo-500 dark:hover:text-indigo-400 border border-transparent"
          }`}
        >
          <svg className="w-2.5 h-2.5" fill={todoNoteIds[todo.id] ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        </button>

        {todo.scheduledSlot && <ScheduledSlotBadge slot={todo.scheduledSlot} />}

        {!isParent && todo.status === "active" && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); openAssignModal(todo); }}
            title={t("assign.label")}
            aria-label={t("assign.label")}
            className="w-6 h-6 rounded flex items-center justify-center border border-cyan-200/90 dark:border-cyan-500/35 bg-cyan-50/90 dark:bg-cyan-950/40 text-cyan-600 dark:text-cyan-400 hover:border-cyan-400 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 hover:text-cyan-700 dark:hover:text-cyan-300 dark:hover:border-cyan-400 transition-colors ring-1 ring-inset ring-cyan-200/50 dark:ring-cyan-400/20"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </button>
        )}

        {isParent && todo.status === "active" && (!todo.assignedTo || todo.assignedTo === meUid) && (() => {
          const phase = todo.phaseId ? orderedPhases.find((p) => p.id === todo.phaseId) : undefined;
          return (
            <SlotPicker
              todoId={todo.id}
              scheduledSlot={todo.scheduledSlot}
              suggestedSlot={todo.suggestedSlot}
              onBooked={handleScheduleUpdate}
              onCleared={handleScheduleUpdate}
              analyticsSource="project"
              dateMin={phase?.startDate ?? undefined}
              dateMax={phase?.endDate ?? undefined}
            />
          );
        })()}

        {todo.assignedTo && todo.assignedTo !== meUid && (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
            ← {displayName(todo.userId)}
          </span>
        )}
        {todo.assignedTo && todo.assignedTo !== todo.userId && todo.userId === meUid && (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300">
            → {displayName(todo.assignedTo)}
          </span>
        )}

        {orderedPhases.length > 0 && (
          <select
            value={todo.phaseId ?? ""}
            onChange={(e) => { e.stopPropagation(); handleMoveTaskToPhase(todo.id, e.target.value || null); }}
            className="text-[10px] rounded border border-zinc-200 dark:border-slate-700 bg-transparent text-zinc-500 dark:text-slate-400 px-1 py-0.5 opacity-100 md:opacity-0 md:group-hover/task:opacity-100 transition-opacity cursor-pointer"
            title={t("phase.moveToPhase")}
            onClick={(e) => e.stopPropagation()}
          >
            <option value="">{t("phase.unassigned")}</option>
            {orderedPhases.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )}

        {todo.assignedTo === meUid && todo.userId !== meUid && todo.assignmentStatus !== "accepted" && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button type="button" onClick={(e) => { e.stopPropagation(); handleAcceptDeclineTask(todo, "accepted"); }} title={t("assign.accept")} className="text-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors p-0.5">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </button>
            {todo.assignmentStatus !== "declined" && (
              <button type="button" onClick={(e) => { e.stopPropagation(); handleAcceptDeclineTask(todo, "declined"); }} title={t("assign.decline")} className="text-red-400 hover:text-red-600 dark:hover:text-red-300 transition-colors p-0.5">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            )}
          </div>
        )}
        <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/task:opacity-100 transition-opacity shrink-0">
          {todo.status === "active" && (
            <button type="button" onClick={(e) => { e.stopPropagation(); handleTaskStatusChange(todo, "cancelled"); }} title={t("filter.cancelled")} className="text-zinc-400 hover:text-amber-600 transition-colors p-0.5">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" /></svg>
            </button>
          )}
          <button type="button" onClick={(e) => { e.stopPropagation(); handleUnlinkTask(todo); }} title={t("projects.unlinkTask")} className="text-zinc-400 hover:text-orange-500 transition-colors p-0.5">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13.181 8.68a4.503 4.503 0 011.903 6.405m-9.768-2.782L3.56 14.06a4.5 4.5 0 006.364 6.365l.707-.707m6.062-9.192l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-.707.707" /></svg>
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); handleDeleteTask(todo); }} title={t("projects.delete")} className="text-zinc-400 hover:text-red-500 transition-colors p-0.5">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>
      </div>
      </div>
    );
  };

  let taskCounter = 0;

  return (
    <AppShell>
      <div className={`${fullScreen ? "" : "max-w-[1200px]"} mx-auto space-y-4`}>
        <div className="flex items-center justify-between">
        <button type="button" onClick={() => setSelectedProject(null)} className="inline-flex items-center gap-1.5 text-sm text-zinc-500 dark:text-slate-400 hover:text-zinc-700 dark:hover:text-slate-200 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          {t("projects.backToList")}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportChoiceOpen(true)}
            className="inline-flex items-center gap-2 rounded border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-zinc-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-700 transition-colors"
          >
            <svg className="w-4 h-4 shrink-0 text-violet-600 dark:text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            {t("dashboard.importData")}
          </button>
          <button type="button" onClick={() => setFullScreen((f) => !f)} className="text-zinc-400 dark:text-slate-500 hover:text-zinc-600 dark:hover:text-slate-300 transition-colors p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-slate-800" title={fullScreen ? t("projects.exitFullscreen") : t("projects.fullscreen")} aria-label={fullScreen ? t("projects.exitFullscreen") : t("projects.fullscreen")}>
            {fullScreen ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" /></svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" /></svg>
            )}
          </button>
        </div>
        </div>

        {/* Header */}
        <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5">
          {editing ? (
            <div className="space-y-3">
              <input value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400" />
              <textarea value={editDesc} onChange={(e) => setEditDesc(e.target.value)} rows={2} className="w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400" />
              <div className="flex gap-2">
                <button type="button" onClick={handleSaveEdit} className="rounded bg-slate-700 dark:bg-slate-600 px-4 py-2 text-sm font-medium text-white dark:text-slate-100 hover:bg-slate-800 dark:hover:bg-slate-500 transition-colors">{t("settings.save")}</button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setEditName(selectedProject.name);
                    setEditDesc(selectedProject.description ?? "");
                  }}
                  className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("projects.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-zinc-900 dark:text-slate-100">{selectedProject.name}</h2>
                {selectedProject.description && <p className="text-sm text-zinc-500 dark:text-slate-400 mt-1">{selectedProject.description}</p>}
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs text-zinc-400 dark:text-slate-500">{teamName(selectedProject.teamId)}</span>
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${selectedProject.status === "active" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-zinc-200 text-zinc-600 dark:bg-slate-700 dark:text-slate-400"}`}>
                    {t(`projects.${selectedProject.status}`)}
                  </span>
                  <span className="text-xs text-zinc-400 dark:text-slate-500">{orderedPhases.length} {t("projects.phases").toLowerCase()} · {projectTodos.filter((td) => !td.parentId).length} {t("projects.tasks")}</span>
                </div>
                {completionStats.total > 0 && (
                  <div className="flex items-center gap-2 mt-2">
                    <div className="flex-1 h-2 rounded-full bg-zinc-100 dark:bg-slate-700 overflow-hidden max-w-[200px]">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${completionStats.pct}%` }} />
                    </div>
                    <span className="text-[10px] font-medium text-zinc-500 dark:text-slate-400">{completionStats.pct}% ({completionStats.done}/{completionStats.total})</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={() => setShowAddPhase(true)} className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors" title={t("phase.add")}>
                  + {t("projects.phases")}
                </button>
                <button onClick={() => { setEditing(true); setEditName(selectedProject.name); setEditDesc(selectedProject.description); }} className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">
                  {t("projects.edit")}
                </button>
                {selectedProject.status === "active" ? (
                  <button
                    type="button"
                    title={t("projects.archive")}
                    aria-label={t("projects.archive")}
                    onClick={() => {
                      const id = selectedProject.id;
                      const name = selectedProject.name;
                      setProjectArchiveConfirm({
                        title: t("projects.archive"),
                        message: `« ${name} » — ${t("projects.confirmArchiveHint")}`,
                        action: () => {
                          setProjectArchiveConfirm(null);
                          void (async () => {
                            try {
                              const updated = await updateProject(id, { status: "archived" });
                              setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                              setSelectedProject(updated);
                              await refreshProject(id);
                              onTaskImportSuccess?.();
                            } catch (err) {
                              toast.error(formatUserFacingError(err, "toast.genericError"));
                            }
                          })();
                        },
                      });
                    }}
                    className="rounded border border-zinc-300 dark:border-slate-600 p-1.5 text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 hover:text-amber-600 dark:hover:text-amber-500 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    title={t("projects.restore")}
                    aria-label={t("projects.restore")}
                    onClick={() => void handleArchiveRestore(selectedProject)}
                    className="rounded border border-zinc-300 dark:border-slate-600 p-1.5 text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                    </svg>
                  </button>
                )}
                <ExportImportDropdown
                  exportCsv={() => exportProjectData(selectedProject.id, "csv")}
                  exportJson={() => exportProjectData(selectedProject.id, "json")}
                  onImport={async (file) => { const r = await importProjectTasksFile(selectedProject.id, file); await refreshProject(selectedProject.id); return r; }}
                  templateCsv="title,priority,effort,estimatedMinutes,startDate,deadline,tags,phaseName,assignedTo\nMy task,medium,medium,,,,,Phase 1,"
                  templateJson={JSON.stringify([{ title: "My task", priority: "medium", effort: "medium", phaseName: "Phase 1" }], null, 2)}
                />
                <PageHelpButton helpId="projects.detail" />
              </div>
            </div>
          )}
        </div>

        {/* Tags */}
        <div className="flex flex-wrap items-center gap-2">
          {(selectedProject.tags ?? []).map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-900/30 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300">
              {tag}
              <button type="button" onClick={() => handleRemoveTag(tag)} className="ml-0.5 text-blue-400 hover:text-red-500 dark:text-blue-400 dark:hover:text-red-400 transition-colors">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </span>
          ))}
          <div className="inline-flex items-center gap-1">
            <input type="text" placeholder={t("projects.tagPlaceholder")} value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddTag(); } }} className="w-28 rounded-full border border-dashed border-zinc-300 dark:border-slate-600 bg-transparent px-2.5 py-1 text-xs text-zinc-700 dark:text-slate-300 placeholder:text-zinc-400 dark:placeholder:text-slate-500 focus:border-blue-400 dark:focus:border-blue-500 focus:outline-none" />
            {newTag.trim() && (
              <button type="button" onClick={handleAddTag} className="rounded-full bg-blue-600 dark:bg-blue-500 p-0.5 text-white hover:bg-blue-700 dark:hover:bg-blue-400 transition-colors">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
              </button>
            )}
          </div>
        </div>

        {/* Parent project breadcrumb */}
        {parentProject && (
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-slate-400">
            <span>{t("projects.parentProject")} :</span>
            <button type="button" onClick={() => handleSelectProject(parentProject)} className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium">{parentProject.name}</button>
          </div>
        )}

        {/* Project settings — collapsible (structure / ACL / portal / timesheet / fields) */}
        <div className="rounded-lg border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center gap-1 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-slate-800/80 transition-colors">
            <button
              type="button"
              onClick={() => setProjectOrgOpen((o) => !o)}
              className="flex-1 flex items-center justify-between gap-3 text-left min-w-0"
              aria-expanded={projectOrgOpen}
            >
              <span className="text-sm font-semibold text-zinc-800 dark:text-slate-100 truncate">
                {t("projects.settingsPanelTitle")}
              </span>
              <svg
                className={`w-5 h-5 shrink-0 text-zinc-400 transition-transform ${projectOrgOpen ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            <InfoHint>{t("projects.settingsPanelHint")}</InfoHint>
          </div>

          {projectOrgOpen && (
            <div className="space-y-4 border-t border-zinc-200 dark:border-slate-700 p-4">
        {!selectedProject.parentProjectId && (subProjects.length > 0 || selectedProject.status === "active") && (
          <div className="bg-zinc-50/80 dark:bg-slate-800/40 rounded-md border border-zinc-200 dark:border-slate-700 p-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold text-zinc-500 dark:text-slate-400 uppercase tracking-wider">{t("projects.subProjects")} ({subProjects.length})</h4>
              {selectedProject.status === "active" && !showCreateSub && (
                <button type="button" onClick={() => setShowCreateSub(true)} className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium">+ {t("projects.addSubProject")}</button>
              )}
            </div>
            {showCreateSub && (
              <div className="flex gap-2 mb-3">
                <input type="text" placeholder={t("projects.namePlaceholder")} value={subName} onChange={(e) => setSubName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") handleCreateSubProject(); if (e.key === "Escape") setShowCreateSub(false); }} autoFocus className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-3 py-1.5 text-sm dark:bg-slate-800 dark:text-slate-100 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400" />
                <button onClick={handleCreateSubProject} disabled={creatingSub || !subName.trim()} className="rounded bg-slate-700 dark:bg-slate-600 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-100 disabled:opacity-40">{t("settings.save")}</button>
                <button onClick={() => { setShowCreateSub(false); setSubName(""); }} className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-1.5 text-xs text-zinc-600 dark:text-slate-300">{t("projects.cancel")}</button>
              </div>
            )}
            {subProjects.length > 0 && (
              <div className="space-y-1">
                {subProjects.map((sub) => (
                  <div key={sub.id} className="flex items-stretch gap-1 rounded-md border border-transparent hover:border-zinc-200 dark:hover:border-slate-600">
                    <button type="button" onClick={() => handleSelectProject(sub)} className="flex-1 flex items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors text-left min-w-0">
                      <span className="font-medium text-zinc-800 dark:text-slate-200 truncate">{sub.name}</span>
                      <span className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded ${sub.status === "active" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-zinc-200 text-zinc-600 dark:bg-slate-700 dark:text-slate-400"}`}>{t(`projects.${sub.status}`)}</span>
                    </button>
                    {selectedProject.status === "active" && sub.status === "active" && (
                      <button
                        type="button"
                        title={t("projects.mergeSubHint")}
                        disabled={mergingSubId === sub.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void runMergeSubproject(sub);
                        }}
                        className="shrink-0 px-2 py-1 text-[10px] font-semibold rounded-md border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-50"
                      >
                        {mergingSubId === sub.id ? "…" : t("projects.mergeSub")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {selectedProject.teamId && accessPanel && (
          <div className="bg-zinc-50/80 dark:bg-slate-800/40 rounded-md border border-zinc-200 dark:border-slate-700 p-4">
            <h4 className="text-xs font-semibold text-zinc-500 dark:text-slate-400 uppercase tracking-wider mb-3 inline-flex items-center gap-1.5">
              {t("projects.projectAccess")}
              <InfoHint>
                {t("projects.projectAccessDesc")}
                {accessPanel.roster.length >= 2 ? (
                  <>
                    {" "}
                    {t("projects.raciLiteHint")}
                  </>
                ) : null}
              </InfoHint>
            </h4>
            {accessPanel.roster.length < 2 ? (
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mb-3">
                {t("projects.raciNeedsCollab")}
              </p>
            ) : null}
            {accessLoading ? (
              <div className="flex justify-center py-4"><div className="w-5 h-5 border-2 border-slate-300 border-t-slate-700 rounded-full animate-spin" /></div>
            ) : (
              <>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {accessPanel.roster.map((email) => (
                    <div key={email} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                      <span className="text-sm text-zinc-800 dark:text-slate-200 flex-1 min-w-[140px] truncate" title={email}>{email}</span>
                      <select
                        value={roleDraft[email] ?? ""}
                        disabled={!accessPanel.canManage}
                        onChange={(e) => setRoleDraft((d) => ({ ...d, [email]: e.target.value }))}
                        className="rounded border border-zinc-300 dark:border-slate-600 px-2 py-1.5 text-xs dark:bg-slate-800 dark:text-slate-100 disabled:opacity-60 min-w-[140px]"
                      >
                        <option value="">{t("projects.accessRoleNone")}</option>
                        <option value="viewer">{t("projects.accessRoleViewer")}</option>
                        <option value="editor">{t("projects.accessRoleEditor")}</option>
                        <option value="admin">{t("projects.accessRoleAdmin")}</option>
                      </select>
                    </div>
                  ))}
                </div>
                {accessPanel.canManage && (
                  <button
                    type="button"
                    onClick={() => void handleSaveProjectAccess()}
                    disabled={accessSaving}
                    className="mt-3 rounded bg-slate-700 dark:bg-slate-600 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-100 hover:bg-slate-800 dark:hover:bg-slate-500 disabled:opacity-50 transition-colors"
                  >
                    {accessSaving ? "…" : t("projects.saveAccess")}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {!loadingTodos && canManageProject && <ClientPortalPanel />}

        {!loadingTodos && (
          <ProjectTimesheetPanel projectId={selectedProject.id} />
        )}

        {!loadingTodos && (
          <ProjectCustomFieldsPanel
            projectId={selectedProject.id}
            fields={selectedProject.customFieldDefs ?? []}
            canEdit={canEditProjectContent}
            canUse={!!user?.entitlements?.integrations}
            onChange={() => void refreshProjectMeta()}
          />
        )}

            </div>
          )}
        </div>

        {/* Off-DOM capture target for steering PDF — must clip, not offset:
            a wide 2030+ Gantt used to bleed into the viewport with left:-10000px. */}
        {!loadingTodos && hasGanttExportData(projectTodos) && (
          <div
            aria-hidden
            className="pointer-events-none fixed left-0 top-0 z-[-1] h-px w-px overflow-hidden"
          >
            <div ref={ganttExportRef} className="absolute left-0 top-0 bg-white p-4 text-zinc-900">
              <h3 className="text-sm font-semibold text-zinc-700 mb-4">{t("gantt.title")}</h3>
              <GanttChart
                variant="export"
                phases={orderedPhases}
                tasks={projectTodos}
                milestones={selectedProject.milestones ?? []}
                t={t}
                locale={locale}
              />
            </div>
          </div>
        )}

        {/* Tab bar — Pilotage first-class */}
        <div className="sticky top-0 z-10 flex items-center gap-1 bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-1">
          {DETAIL_TABS.map((tab) => (
            <button key={tab} type="button" onClick={() => setDetailTab(tab)} className={`flex-1 rounded px-3 py-2 text-sm font-medium transition-colors ${detailTab === tab ? "bg-emerald-600 dark:bg-emerald-500 text-white" : "text-zinc-500 dark:text-slate-400 hover:text-zinc-700 dark:hover:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800"}`}>
              {t(`projects.${tab}`)}
            </button>
          ))}
        </div>

        {!user?.entitlements?.integrations && !user?.earlyBird && (detailTab === "board" || detailTab === "kanban" || detailTab === "gantt") && (
          <EarlyBirdUnlockCard variant="compact" onEnrolled={async () => { await refresh(); }} className="mt-1" />
        )}

        {loadingTodos ? (
          <div className="flex justify-center py-10"><div className="w-5 h-5 border-2 border-slate-300 border-t-slate-700 rounded-full animate-spin" /></div>
        ) : detailTab === "pilotage" ? (
          <div className="space-y-4">
            <ProjectSteeringPanel
              ref={steeringPanelRef}
              project={selectedProject}
              todos={projectTodos}
              t={t}
              locale={locale}
              onExportPdf={handleExportSteeringPdf}
              exportingPdf={exportingSteeringPdf}
              onOpenTodo={openTodoFromSteering}
              onCommitteePack={handleCommitteePack}
              committeePackBusy={committeePackBusy}
            />
            <AssistPmoPanel projectId={selectedProject.id} committeeOnly />
            {baselineSnap && (
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {t("projects.lastBaseline")}: {new Date(baselineSnap.at).toLocaleString(locale === "fr" ? "fr-FR" : "en-US")}
                {" · "}
                {baselineSnap.health}
                {baselineSnap.completionRatio != null ? ` · ${baselineSnap.completionRatio}%` : ""}
              </p>
            )}
            <ProjectShareLinksPanel projectId={selectedProject.id} canManage={canManageProject} />
            <ProjectMilestonesPanel
              projectId={selectedProject.id}
              phases={orderedPhases}
              milestones={selectedProject.milestones ?? []}
              canEdit={canEditProjectContent}
              onChange={() => void refreshProjectMeta()}
            />
            {projectTodos.length > 0 && (
              <div className="rounded-lg border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
                <h4 className="text-xs font-semibold text-zinc-500 dark:text-slate-400 uppercase tracking-wider mb-3">{t("projects.timeAllocation")}</h4>
                <div className="flex flex-wrap gap-3">
                  {orderedPhases.map((phase) => {
                    const mins = timeByPhase.byPhase.get(phase.id) ?? 0;
                    if (mins === 0) return null;
                    return (
                      <div key={phase.id} className="flex items-center gap-2 rounded-md border border-zinc-100 dark:border-slate-700 px-3 py-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: phase.color }} />
                        <span className="text-xs text-zinc-600 dark:text-slate-300">{phase.name}</span>
                        <span className="text-xs font-semibold text-zinc-900 dark:text-slate-100">{formatMins(mins)}</span>
                      </div>
                    );
                  })}
                  {(timeByPhase.byPhase.get("__none__") ?? 0) > 0 && (
                    <div className="flex items-center gap-2 rounded-md border border-zinc-100 dark:border-slate-700 px-3 py-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-zinc-300 dark:bg-slate-600" />
                      <span className="text-xs text-zinc-600 dark:text-slate-300">{t("projects.unassignedPhase")}</span>
                      <span className="text-xs font-semibold text-zinc-900 dark:text-slate-100">{formatMins(timeByPhase.byPhase.get("__none__")!)}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 ml-auto">
                    <span className="text-xs font-medium text-zinc-500 dark:text-slate-400">{t("projects.totalTime")}</span>
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{formatMins(timeByPhase.total)}</span>
                  </div>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-3 text-sm">
              <Link href={`/todos`} className="text-indigo-600 dark:text-indigo-400 hover:underline">{t("nav.myTasks")}</Link>
              <Link href="/agenda" className="text-indigo-600 dark:text-indigo-400 hover:underline">{t("nav.agenda")}</Link>
              <Link href="/teams/portfolio" className="text-indigo-600 dark:text-indigo-400 hover:underline">{t("projects.portfolioLink")}</Link>
            </div>
          </div>
        ) : detailTab === "board" ? (
          <DndContext sensors={dndSensors} collisionDetection={closestCorners} onDragStart={handleBoardDragStart} onDragEnd={handleBoardDragEnd}>
          <BoardPhaseContext items={orderedPhases.map((p) => p.id)}>
          <div className="space-y-4">
            {orderedPhases.map((phase) => {
              taskCounter = 0;
              const phaseTasks = tasksByPhase.get(phase.id) ?? [];
              const parentTasks = phaseTasks.filter((td) => !td.parentId);
              const phaseActive = parentTasks.filter((td) => td.status === "active");
              const phaseDone = parentTasks.filter((td) => td.status !== "active");
              const sortedParents = [...phaseActive, ...phaseDone];
              const isEditing = editingPhaseId === phase.id;

              return (
                <SortableBoardPhaseSection key={phase.id} id={phase.id}>
                <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 overflow-hidden">
                  <div className="px-4 py-3 border-b border-zinc-200 dark:border-slate-700 flex items-center gap-3">
                    <div className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: phase.color }} />
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2 flex-wrap">
                        <input value={editPhaseName} onChange={(e) => setEditPhaseName(e.target.value)} className="rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-sm dark:bg-slate-800 dark:text-slate-100 flex-1 min-w-[120px]" />
                        <input type="date" value={editPhaseStart} onChange={(e) => setEditPhaseStart(e.target.value)} min={parentDateRange.start ?? undefined} max={parentDateRange.end ?? undefined} className="rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-xs dark:bg-slate-800 dark:text-slate-100" />
                        <input type="date" value={editPhaseEnd} onChange={(e) => setEditPhaseEnd(e.target.value)} min={parentDateRange.start ?? undefined} max={parentDateRange.end ?? undefined} className="rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-xs dark:bg-slate-800 dark:text-slate-100" />
                        <button onClick={handleSavePhase} className="rounded bg-slate-700 dark:bg-slate-600 px-3 py-1 text-xs font-medium text-white dark:text-slate-100">{t("settings.save")}</button>
                        <button onClick={() => setEditingPhaseId(null)} className="text-xs text-zinc-400 hover:text-zinc-600">{t("projects.cancel")}</button>
                      </div>
                    ) : (
                      <>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-semibold text-zinc-700 dark:text-slate-300">{phase.name}</h3>
                          <div className="flex items-center gap-2 mt-0.5">
                            {phase.startDate && <span className="text-[10px] text-zinc-400 dark:text-slate-500">{phase.startDate}</span>}
                            {phase.startDate && phase.endDate && <span className="text-[10px] text-zinc-300 dark:text-slate-600">→</span>}
                            {phase.endDate && <span className="text-[10px] text-zinc-400 dark:text-slate-500">{phase.endDate}</span>}
                            <span className="text-[10px] text-zinc-400 dark:text-slate-500">{parentTasks.length} {t("phase.tasks")}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" onClick={() => { setAddTaskPhaseId(phase.id); setShowAddTask(true); }} className="text-zinc-400 hover:text-blue-500 transition-colors p-1" title={t("projects.addTask")}>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                          </button>
                          {canConvertToSubproject ? (
                            <button type="button" onClick={() => openConvertPhase(phase.id)} className="text-zinc-400 hover:text-cyan-500 transition-colors p-1" title={t("projects.convertToSubproject")}>
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                            </button>
                          ) : (
                            <span className="p-1 text-zinc-300 dark:text-slate-600 cursor-not-allowed" title={t("projects.convertNestedProjectHint")}>
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                            </span>
                          )}
                          <button type="button" onClick={() => { setEditingPhaseId(phase.id); setEditPhaseName(phase.name); setEditPhaseStart(phase.startDate ?? ""); setEditPhaseEnd(phase.endDate ?? ""); }} className="text-zinc-400 hover:text-amber-500 transition-colors p-1" title={t("phase.edit")}>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          </button>
                          <button type="button" onClick={() => handleDeletePhase(phase.id)} className="text-zinc-400 hover:text-red-500 transition-colors p-1" title={t("phase.delete")}>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="p-3">
                    <SortablePhaseContainer id={phase.id} items={sortedParents.map((t) => t.id)}>
                      {sortedParents.length === 0 ? (
                        <p className="text-xs text-zinc-400 dark:text-slate-500 italic text-center py-4">{t("projects.noTasks")}</p>
                      ) : (
                        sortedParents.map((todo) => {
                          taskCounter++;
                          const parentNum = String(taskCounter);
                          const subs = getSubtasks(todo.id);
                          return (
                            <div key={todo.id}>
                              <SortableBoardTaskRow id={todo.id}>
                                {renderTaskRow(todo, parentNum)}
                              </SortableBoardTaskRow>
                              {subs.length > 0 && (
                                <SortableSubtaskList parentId={todo.id} items={subs.map((s) => s.id)}>
                                  {subs.map((sub, si) => (
                                    <SortableSubtaskRow key={sub.id} id={sub.id} parentId={todo.id}>
                                      {renderTaskRow(sub, `${parentNum}.${si + 1}`)}
                                    </SortableSubtaskRow>
                                  ))}
                                </SortableSubtaskList>
                              )}
                            </div>
                          );
                        })
                      )}
                    </SortablePhaseContainer>
                  </div>
                </div>
                </SortableBoardPhaseSection>
              );
            })}

            {(() => {
              taskCounter = 0;
              const unassigned = tasksByPhase.get("__none__") ?? [];
              const parentUnassigned = unassigned.filter((td) => !td.parentId);
              const unActive = parentUnassigned.filter((td) => td.status === "active");
              const unDone = parentUnassigned.filter((td) => td.status !== "active");
              const sortedUnassigned = [...unActive, ...unDone];
              if (sortedUnassigned.length === 0 && orderedPhases.length > 0) return null;
              return (
                <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 overflow-hidden">
                  <div className="px-4 py-3 border-b border-zinc-200 dark:border-slate-700 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-500 dark:text-slate-400">{t("phase.unassigned")} ({parentUnassigned.length})</h3>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => { setAddTaskPhaseId(null); setShowAddTask(true); }} className="text-zinc-400 hover:text-blue-500 transition-colors p-1">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                      </button>
                    </div>
                  </div>
                  <div className="p-3">
                    <SortablePhaseContainer id="__none__" items={sortedUnassigned.map((t) => t.id)}>
                      {sortedUnassigned.length === 0 ? (
                        <p className="text-xs text-zinc-400 dark:text-slate-500 italic text-center py-4">{t("projects.noTasks")}</p>
                      ) : (
                        sortedUnassigned.map((todo) => {
                          taskCounter++;
                          const parentNum = String(taskCounter);
                          const subs = getSubtasks(todo.id);
                          return (
                            <div key={todo.id}>
                              <SortableBoardTaskRow id={todo.id}>
                                {renderTaskRow(todo, parentNum)}
                              </SortableBoardTaskRow>
                              {subs.length > 0 && (
                                <SortableSubtaskList parentId={todo.id} items={subs.map((s) => s.id)}>
                                  {subs.map((sub, si) => (
                                    <SortableSubtaskRow key={sub.id} id={sub.id} parentId={todo.id}>
                                      {renderTaskRow(sub, `${parentNum}.${si + 1}`)}
                                    </SortableSubtaskRow>
                                  ))}
                                </SortableSubtaskList>
                              )}
                            </div>
                          );
                        })
                      )}
                    </SortablePhaseContainer>
                  </div>
                </div>
              );
            })()}
          </div>
          </BoardPhaseContext>
          <DragOverlay>
            {boardDraggedTodo ? (
              <div className="bg-white dark:bg-slate-900 rounded-md border-2 border-blue-400 dark:border-blue-500 p-2.5 shadow-xl rotate-1 opacity-90 max-w-md">
                <p className="text-sm font-medium text-zinc-800 dark:text-slate-200 truncate">{boardDraggedTodo.title}</p>
                <div className="flex items-center gap-1 mt-1">
                  <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${PRIORITY_BADGES[boardDraggedTodo.priority].cls}`}>{t(`priority.${boardDraggedTodo.priority}`)}</span>
                </div>
              </div>
            ) : null}
          </DragOverlay>
          </DndContext>
        ) : detailTab === "kanban" ? (
          <DndContext sensors={dndSensors} collisionDetection={closestCorners} onDragStart={handleKanbanDragStart} onDragEnd={handleKanbanDragEnd}>
            <div className="overflow-x-auto pb-4">
              <div className="flex flex-col md:flex-row gap-4 md:min-w-0" style={{ minWidth: typeof window !== "undefined" && window.innerWidth >= 768 ? Math.max(orderedPhases.length + 1, 3) * 290 + "px" : undefined }}>
                {(() => {
                  const kanbanPhases = orderedPhases.length > 0
                    ? orderedPhases
                    : [{ id: "__none__", name: t("phase.unassigned"), color: "#94a3b8", order: 0, projectId: "", startDate: null, endDate: null, createdAt: "" } as ProjectPhase];
                  const validKanbanPhaseIds = new Set(orderedPhases.map((p) => p.id));
                  const unassigned = projectTodos.filter(
                    (td) => !td.parentId && (!td.phaseId || !validKanbanPhaseIds.has(td.phaseId))
                  );
                  const phaseIds = kanbanPhases.map((p) => p.id);

                  return (
                    <KanbanPhaseContext items={phaseIds}>
                      {kanbanPhases.map((phase) => {
                        const isReal = phase.id !== "__none__";
                        const phaseTasks = isReal ? projectTodos.filter((td) => !td.parentId && td.phaseId === phase.id) : unassigned;
                        const active = phaseTasks.filter((td) => td.status === "active");
                        const completed = phaseTasks.filter((td) => td.status === "completed");
                        const other = phaseTasks.filter((td) => td.status !== "active" && td.status !== "completed");

                        const phaseHeader = (
                          <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-slate-700 flex items-center gap-2 shrink-0 group/phase" onClick={(e) => e.stopPropagation()}>
                              <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: phase.color }} />
                              <span className="text-sm font-semibold text-zinc-700 dark:text-slate-200 truncate flex-1">{phase.name}</span>
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-zinc-200 dark:bg-slate-700 text-zinc-600 dark:text-slate-400">{phaseTasks.length}</span>
                              <div className="flex items-center gap-0.5 opacity-0 group-hover/phase:opacity-100 transition-opacity shrink-0">
                                <button type="button" onClick={() => { setAddTaskPhaseId(isReal ? phase.id : null); setShowAddTask(true); }} className="text-zinc-400 hover:text-blue-500 transition-colors p-0.5" title={t("projects.addTask")}>
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                                </button>
                                {isReal && canConvertToSubproject ? (
                                  <button type="button" onClick={() => openConvertPhase(phase.id)} className="text-zinc-400 hover:text-cyan-500 transition-colors p-0.5" title={t("projects.convertToSubproject")}>
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                                  </button>
                                ) : isReal ? (
                                  <span className="p-0.5 text-zinc-300 dark:text-slate-600 cursor-not-allowed" title={t("projects.convertNestedProjectHint")}>
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                                  </span>
                                ) : null}
                                {isReal && (
                                  <>
                                    <button type="button" onClick={() => { setEditingPhaseId(phase.id); setEditPhaseName(phase.name); setEditPhaseStart(phase.startDate ?? ""); setEditPhaseEnd(phase.endDate ?? ""); }} className="text-zinc-400 hover:text-amber-500 transition-colors p-0.5" title={t("phase.edit")}>
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                    </button>
                                    <button type="button" onClick={() => handleDeletePhase(phase.id)} className="text-zinc-400 hover:text-red-500 transition-colors p-0.5" title={t("phase.delete")}>
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                        );

                        return (
                          <SortableKanbanPhaseColumn key={phase.id} id={phase.id} dragHandle={phaseHeader}>
                            <DroppablePhaseColumn id={phase.id}>
                              {active.length === 0 && completed.length === 0 && other.length === 0 && (
                                canEditProjectContent ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isReal) {
                                        setInlineAddPhaseId(phase.id);
                                        setNewTaskTitle("");
                                        setAddTaskPhaseId(phase.id);
                                      } else {
                                        setAddTaskPhaseId(null);
                                        setShowAddTask(true);
                                      }
                                    }}
                                    className="w-full text-xs text-zinc-400 dark:text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/20 rounded-lg px-2 py-4 transition-colors flex flex-col items-center justify-center gap-1"
                                  >
                                    <span className="italic">{t("projects.phaseColumnEmpty")}</span>
                                    <span className="inline-flex items-center gap-1 font-medium not-italic text-emerald-600 dark:text-emerald-400">
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                                      {t("projects.addTask")}
                                    </span>
                                  </button>
                                ) : (
                                  <p className="text-xs text-zinc-400 dark:text-slate-500 italic text-center py-4">{t("projects.phaseColumnEmpty")}</p>
                                )
                              )}
                              {active.map((todo) => {
                                const dl = deadlineLabel(todo.deadline, t);
                                const subs = getSubtasks(todo.id);
                                return (
                                  <DraggableKanbanCard key={todo.id} id={todo.id}>
                                    <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-2.5 hover:shadow-md transition-shadow cursor-grab active:cursor-grabbing group/card" onClick={(e) => { e.preventDefault(); openEdit(todo); }}>
                                      <div className="flex items-start gap-2">
                                        <button type="button" onClick={(e) => { e.stopPropagation(); handleTaskStatusChange(todo, "completed"); }} className="w-4 h-4 mt-0.5 rounded border border-zinc-300 dark:border-slate-600 flex items-center justify-center text-zinc-400 hover:border-green-500 hover:text-green-500 transition-colors shrink-0">
                                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                        </button>
                                        <p className="text-sm font-medium text-zinc-800 dark:text-slate-200 leading-snug flex-1 min-w-0">{displayTodoTitle(todo.title, t("todos.untitled"))}</p>
                                        <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/card:opacity-100 transition-opacity shrink-0">
                                          <button type="button" onClick={(e) => { e.stopPropagation(); openAssignModal(todo); }} className="text-zinc-400 hover:text-cyan-500 transition-colors p-0.5" title={t("assign.label")}>
                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                            </svg>
                                          </button>
                                          <button type="button" onClick={(e) => { e.stopPropagation(); openSubtaskModal(todo); }} className="text-zinc-400 hover:text-blue-500 transition-colors p-0.5" title={t("subtask.add")}>
                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                                          </button>
                                          <button type="button" onClick={(e) => { e.stopPropagation(); handleDeleteTask(todo); }} className="text-zinc-400 hover:text-red-500 transition-colors p-0.5">
                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                          </button>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1 mt-2 flex-wrap">
                                        {taskHasActiveBlockers(todo) && (
                                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" title={t("dependencies.blockedBadge")}>
                                            ⛔ {t("dependencies.blockedBadge")}
                                          </span>
                                        )}
                                        <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${PRIORITY_BADGES[todo.priority].cls}`}>{t(`priority.${todo.priority}`)}</span>
                                        <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${EFFORT_BADGES[todo.effort ?? "medium"].cls}`}>{t(EFFORT_BADGES[todo.effort ?? "medium"].tKey)}</span>
                                        {dl && <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${dl.cls}`}>{dl.text}</span>}
                                        {subs.length > 0 && <span className="text-[9px] font-medium text-blue-500 bg-blue-50 dark:bg-blue-950/40 px-1 py-0.5 rounded">{subs.length} ↳</span>}
                                        {todo.estimatedMinutes != null && todo.estimatedMinutes > 0 && <span className="text-[9px] font-medium text-zinc-400 dark:text-slate-500">⏱ {formatMins(todo.estimatedMinutes)}</span>}
                                        <CommentHoverIcon todoId={todo.id} commentCount={commentCounts[todo.id] ?? 0} />
                                        <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); openEdit(todo); }}
                                          title={t("a11y.taskAttachments")}
                                          aria-label={t("a11y.taskAttachments")}
                                          className="w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors border border-transparent text-zinc-300 dark:text-slate-600 hover:text-amber-600 dark:hover:text-amber-400"
                                        >
                                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                                          </svg>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); handleNoteAction(todo); }}
                                          title={todoNoteIds[todo.id] ? t("notes.openLinkedNote") : t("notes.createFromTask")}
                                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors ${
                                            todoNoteIds[todo.id]
                                              ? "text-indigo-500 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700"
                                              : "text-zinc-300 dark:text-slate-600 hover:text-indigo-500 dark:hover:text-indigo-400 border border-transparent"
                                          }`}
                                        >
                                          <svg className="w-2.5 h-2.5" fill={todoNoteIds[todo.id] ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                          </svg>
                                        </button>
                                        {todo.scheduledSlot && <ScheduledSlotBadge slot={todo.scheduledSlot} />}
                                        {todo.status === "active" && (!todo.assignedTo || todo.assignedTo === meUid) && (() => {
                                          const phase = todo.phaseId ? orderedPhases.find((p) => p.id === todo.phaseId) : undefined;
                                          return (
                                            <span
                                              className="inline-flex"
                                              onClick={(e) => e.stopPropagation()}
                                              onPointerDown={(e) => e.stopPropagation()}
                                            >
                                              <SlotPicker
                                                todoId={todo.id}
                                                scheduledSlot={todo.scheduledSlot}
                                                suggestedSlot={todo.suggestedSlot}
                                                onBooked={handleScheduleUpdate}
                                                onCleared={handleScheduleUpdate}
                                                analyticsSource="project"
                                                dateMin={phase?.startDate ?? undefined}
                                                dateMax={phase?.endDate ?? undefined}
                                              />
                                            </span>
                                          );
                                        })()}
                                        {todo.assignedTo && todo.assignedTo !== meUid && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300 truncate max-w-[100px]">← {displayName(todo.userId)}</span>}
                                        {todo.assignedTo && todo.assignedTo !== todo.userId && todo.userId === meUid && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300 truncate max-w-[100px]">→ {displayName(todo.assignedTo)}</span>}
                                        {todo.assignmentStatus && todo.assignedTo && (
                                          <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
                                            todo.assignmentStatus === "accepted" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                              : todo.assignmentStatus === "declined" ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                                                : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                          }`}>{todo.assignmentStatus === "accepted" ? t("assign.statusAccepted") : todo.assignmentStatus === "declined" ? t("assign.statusDeclined") : t("assign.statusPending")}</span>
                                        )}
                                      </div>
                                      {todo.assignedTo === meUid && todo.userId !== meUid && todo.assignmentStatus !== "accepted" && (
                                        <div className="flex items-center gap-1 mt-1.5">
                                          <button type="button" onClick={(e) => { e.stopPropagation(); handleAcceptDeclineTask(todo, "accepted"); }} className="flex-1 rounded border border-emerald-300 dark:border-emerald-700 px-2 py-1 text-[9px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors">
                                            {t("assign.accept")}
                                          </button>
                                          {todo.assignmentStatus !== "declined" && (
                                            <button type="button" onClick={(e) => { e.stopPropagation(); handleAcceptDeclineTask(todo, "declined"); }} className="flex-1 rounded border border-red-300 dark:border-red-700 px-2 py-1 text-[9px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors">
                                              {t("assign.decline")}
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      {subs.length > 0 && (
                                        <div className="mt-2 space-y-1 border-t border-zinc-100 dark:border-slate-800 pt-1.5">
                                          {subs.map((sub) => (
                                            <div key={sub.id} className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-slate-400">
                                              <button type="button" onClick={(e) => { e.stopPropagation(); handleTaskStatusChange(sub, sub.status === "completed" ? "active" : "completed"); }} className={`w-3 h-3 rounded-sm border flex items-center justify-center shrink-0 ${sub.status === "completed" ? "bg-green-500 border-green-500 text-white" : "border-zinc-300 dark:border-slate-600"}`}>
                                                {sub.status === "completed" && <svg className="w-2 h-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
                                              </button>
                                              <span className={`flex-1 min-w-0 truncate ${sub.status === "completed" ? "line-through opacity-60" : ""}`}>{displayTodoTitle(sub.title, t("todos.untitled"))}</span>
                                              <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); openAssignModal(sub); }}
                                                className="text-zinc-300 dark:text-slate-600 hover:text-cyan-500 transition-colors p-0.5 shrink-0"
                                                title={t("assign.label")}
                                              >
                                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                                </svg>
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </DraggableKanbanCard>
                                );
                              })}
                              {completed.length > 0 && (
                                <div className="pt-1">
                                  <p className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-slate-500 font-semibold px-1 mb-1">{t("filter.completed")}</p>
                                  {completed.map((todo) => (
                                    <DraggableKanbanCard key={todo.id} id={todo.id}>
                                      <div className="bg-white/60 dark:bg-slate-900/50 rounded-md border border-zinc-100 dark:border-slate-800 p-2 mb-1.5 opacity-60 cursor-grab active:cursor-grabbing" onClick={(e) => { e.preventDefault(); openEdit(todo); }}>
                                        <div className="flex items-center gap-2">
                                          <button type="button" onClick={() => handleTaskStatusChange(todo, "active")} className="w-4 h-4 rounded bg-green-500 border border-green-500 flex items-center justify-center text-white shrink-0">
                                            <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                          </button>
                                          <span className="text-sm line-through text-zinc-400 dark:text-slate-500 truncate">{displayTodoTitle(todo.title, t("todos.untitled"))}</span>
                                        </div>
                                      </div>
                                    </DraggableKanbanCard>
                                  ))}
                                </div>
                              )}
                              {other.length > 0 && (
                                <div className="pt-1">
                                  <p className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-slate-500 font-semibold px-1 mb-1">{t("filter.cancelled")}</p>
                                  {other.map((todo) => (
                                    <DraggableKanbanCard key={todo.id} id={todo.id}>
                                      <div className="bg-white/60 dark:bg-slate-900/50 rounded-md border border-zinc-100 dark:border-slate-800 p-2 mb-1.5 opacity-40 cursor-grab active:cursor-grabbing" onClick={(e) => { e.preventDefault(); openEdit(todo); }}>
                                        <span className="text-sm line-through text-zinc-400 dark:text-slate-500 truncate">{displayTodoTitle(todo.title, t("todos.untitled"))}</span>
                                      </div>
                                    </DraggableKanbanCard>
                                  ))}
                                </div>
                              )}
                            </DroppablePhaseColumn>
                            <div className="px-2 py-2 border-t border-zinc-200 dark:border-slate-700 shrink-0">
                                {inlineAddPhaseId === phase.id ? (
                                  <form
                                    className="flex gap-1"
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      void handleAddTask(phase.id);
                                    }}
                                  >
                                    <input
                                      autoFocus
                                      value={newTaskTitle}
                                      onChange={(e) => setNewTaskTitle(e.target.value)}
                                      onBlur={() => {
                                        if (!newTaskTitle.trim()) setInlineAddPhaseId(null);
                                      }}
                                      placeholder={t("uiV2.inlineAddTask")}
                                      className="flex-1 min-w-0 rounded-md border border-zinc-300 dark:border-slate-600 px-2 py-1.5 text-xs dark:bg-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                    />
                                    <button
                                      type="button"
                                      title={t("uiV2.moreOptions")}
                                      onClick={() => {
                                        setAddTaskPhaseId(isReal ? phase.id : null);
                                        setShowAddTask(true);
                                        setAddTaskMoreOpen(true);
                                        setInlineAddPhaseId(null);
                                      }}
                                      className="rounded-md px-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-slate-300"
                                    >
                                      ⋯
                                    </button>
                                  </form>
                                ) : canEditProjectContent ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isReal) {
                                        setInlineAddPhaseId(phase.id);
                                        setNewTaskTitle("");
                                        setAddTaskPhaseId(phase.id);
                                      } else {
                                        setAddTaskPhaseId(null);
                                        setShowAddTask(true);
                                      }
                                    }}
                                    className="w-full text-xs text-zinc-400 dark:text-slate-500 hover:text-zinc-600 dark:hover:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-700 rounded px-2 py-1.5 transition-colors flex items-center justify-center gap-1"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                                    {t("projects.addTask")}
                                  </button>
                                ) : null}
                              </div>
                          </SortableKanbanPhaseColumn>
                        );
                      })}

                      {orderedPhases.length > 0 && unassigned.length > 0 && (
                        <div className="flex-shrink-0 w-full md:w-[280px] bg-zinc-50 dark:bg-slate-800/50 rounded-lg border border-zinc-200 dark:border-slate-700 flex flex-col md:max-h-[calc(100vh-280px)]">
                          <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-slate-700 flex items-center gap-2 shrink-0">
                            <span className="w-3 h-3 rounded-sm shrink-0 bg-zinc-400" />
                            <span className="text-sm font-semibold text-zinc-500 dark:text-slate-400 truncate flex-1">{t("phase.unassigned")}</span>
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-zinc-200 dark:bg-slate-700 text-zinc-600 dark:text-slate-400">{unassigned.length}</span>
                          </div>
                          <DroppablePhaseColumn id="__none__">
                            {unassigned.map((todo) => {
                              const dl = deadlineLabel(todo.deadline, t);
                              return (
                                <DraggableKanbanCard key={todo.id} id={todo.id}>
                                  <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-2.5 hover:shadow-md transition-shadow cursor-grab active:cursor-grabbing" onClick={(e) => { e.preventDefault(); openEdit(todo); }}>
                                    <p className="text-sm font-medium text-zinc-800 dark:text-slate-200">{displayTodoTitle(todo.title, t("todos.untitled"))}</p>
                                    <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                                      <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${PRIORITY_BADGES[todo.priority].cls}`}>{t(`priority.${todo.priority}`)}</span>
                                      {dl && <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${dl.cls}`}>{dl.text}</span>}
                                    </div>
                                  </div>
                                </DraggableKanbanCard>
                              );
                            })}
                          </DroppablePhaseColumn>
                        </div>
                      )}
                    </KanbanPhaseContext>
                  );
                })()}
              </div>
            </div>
            <DragOverlay>
              {draggedTodo ? (
                <div className="bg-white dark:bg-slate-900 rounded-md border-2 border-blue-400 dark:border-blue-500 p-2.5 shadow-xl w-[260px] rotate-2 opacity-90">
                  <p className="text-sm font-medium text-zinc-800 dark:text-slate-200 truncate">{draggedTodo.title}</p>
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${PRIORITY_BADGES[draggedTodo.priority].cls}`}>{t(`priority.${draggedTodo.priority}`)}</span>
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : detailTab === "docs" ? (
          <ProjectDocsTab
            projectId={selectedProject.id}
            projectName={selectedProject.name}
            canEdit={canEditProjectContent}
          />
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-semibold text-zinc-700 dark:text-slate-300 mb-4">{t("gantt.title")}</h3>
            {computeProjectSteering(selectedProject, projectTodos).health === "undated" && (
              <p className="mb-3 text-xs text-zinc-500 dark:text-slate-400 rounded-md border border-dashed border-zinc-200 dark:border-slate-700 px-3 py-2 inline-flex items-start gap-1.5">
                <span>{t("projects.ganttUndatedHint")}</span>
                <InfoHint>{t("projects.ganttUndatedTechHint")}</InfoHint>
              </p>
            )}
            <GanttChart
              phases={orderedPhases}
              tasks={projectTodos}
              milestones={selectedProject.milestones ?? []}
              t={t}
              locale={locale}
              canConvertPhaseToSubproject={canConvertToSubproject}
              onConvertPhase={openConvertPhase}
              currentUserId={meUid}
              onScheduleBooked={handleScheduleUpdate}
              onScheduleCleared={handleScheduleUpdate}
              onMoveTask={(taskId, newPhaseId, newIndex) => {
                runPhaseTaskMove(taskId, newPhaseId, newIndex);
              }}
              onReorderSubtasks={handleReorderSubtasks}
              onSubtaskDragBlocked={() => toast.error(t("subtask.dndKeepUnderParent"))}
              onTaskClick={(task) => openEdit(task)}
              onPhaseClick={openPhaseEdit}
              onBarDateMove={(taskId, startDate, deadline) => {
                runDateTaskMove(taskId, startDate, deadline);
              }}
              onPhaseDateChange={(phaseId, startDate, endDate) => {
                void runPhaseDateChange(phaseId, startDate, endDate);
              }}
            />
          </div>
        )}

        {/* Add Phase */}
        {showAddPhase ? (
          <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-4">
            <h4 className="text-sm font-semibold text-zinc-700 dark:text-slate-300 mb-3">{t("phase.add")}</h4>
            <div className="flex flex-col sm:flex-row gap-2">
              <input value={newPhaseName} onChange={(e) => setNewPhaseName(e.target.value)} placeholder={t("phase.namePlaceholder")} className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400" autoFocus />
              <input type="date" value={newPhaseStart} onChange={(e) => setNewPhaseStart(e.target.value)} min={parentDateRange.start ?? undefined} max={parentDateRange.end ?? undefined} className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100" />
              <input type="date" value={newPhaseEnd} onChange={(e) => setNewPhaseEnd(e.target.value)} min={parentDateRange.start ?? undefined} max={parentDateRange.end ?? undefined} className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100" />
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={handleAddPhase} disabled={!newPhaseName.trim()} className="rounded bg-slate-700 dark:bg-slate-600 px-4 py-2 text-sm font-medium text-white dark:text-slate-100 hover:bg-slate-800 dark:hover:bg-slate-500 disabled:opacity-60 transition-colors">{t("projects.save")}</button>
              <button onClick={() => { setShowAddPhase(false); setNewPhaseName(""); }} className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">{t("projects.cancel")}</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setShowAddPhase(true)} className="w-full rounded-md border-2 border-dashed border-zinc-200 dark:border-slate-700 py-3 text-sm font-medium text-zinc-400 dark:text-slate-500 hover:border-zinc-400 dark:hover:border-slate-500 hover:text-zinc-600 dark:hover:text-slate-300 transition-colors">
            + {t("phase.add")}
          </button>
        )}

        {/* Add task modal */}
        {showAddTask && (
          <ViewportOverlay
            open
            onClose={() => { setShowAddTask(false); setAddTaskPhaseId(null); setAddTaskMoreOpen(false); }}
            zClassName="z-[100]"
          >
            <div
              className={sheetPanelClass(
                addTaskNarrow,
                "relative bg-white dark:bg-slate-900 shadow-2xl border border-zinc-200 dark:border-slate-700 w-full max-w-md mx-4 p-6 rounded-xl",
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold text-zinc-900 dark:text-slate-100 mb-4">{t("projects.addTask")}</h3>
              {personalTaskCreateBlocked(user, selectedProject.id, projects) && (
                <div className="mb-3 space-y-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2">
                  <PlanBadge tier="freeQuota" />
                  <SoftLockHint tier="freeQuota" hintKey="quota.free.taskLimitHint" />
                </div>
              )}
              <div className="space-y-3">
                <input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder={t("todos.addPlaceholder")} className="w-full rounded-lg border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500" autoFocus onKeyDown={(e) => { if (e.key === "Enter" && !addTaskMoreOpen) void handleAddTask(); }} />
                <button type="button" onClick={() => setAddTaskMoreOpen((v) => !v)} className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                    {addTaskMoreOpen ? t("uiV2.lessOptions") : t("uiV2.moreOptions")}
                  </button>
                {addTaskMoreOpen && (
                  <>
                <div className="flex gap-3">
                  <select value={newTaskPriority} onChange={(e) => setNewTaskPriority(e.target.value as Priority)} className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100">
                    <option value="high">{t("priority.high")}</option>
                    <option value="medium">{t("priority.medium")}</option>
                    <option value="low">{t("priority.low")}</option>
                  </select>
                  <select value={newTaskEffort} onChange={(e) => setNewTaskEffort(e.target.value as Effort)} className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100">
                    <option value="light">{t("effort.light")}</option>
                    <option value="medium">{t("effort.medium")}</option>
                    <option value="heavy">{t("effort.heavy")}</option>
                  </select>
                </div>
                {(() => {
                  const phaseRange = getPhaseDateRange(addTaskPhaseId);
                  const today = new Date().toISOString().split("T")[0];
                  const minDate = phaseRange.start && phaseRange.start > today ? phaseRange.start : today;
                  return (
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="block text-[10px] font-medium text-zinc-400 dark:text-slate-500 mb-1">{t("projects.startDate")}</label>
                        <input type="date" value={newTaskStartDate} onChange={(e) => setNewTaskStartDate(e.target.value)} min={minDate} max={phaseRange.end ?? undefined} className="w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100" />
                      </div>
                      <div className="flex-1">
                        <label className="block text-[10px] font-medium text-zinc-400 dark:text-slate-500 mb-1">{t("todos.deadlineLabel")}</label>
                        <input type="date" value={newTaskDeadline} onChange={(e) => setNewTaskDeadline(e.target.value)} min={minDate} max={phaseRange.end ?? undefined} className="w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100" />
                      </div>
                    </div>
                  );
                })()}
                {orderedPhases.length > 0 && (
                  <div>
                    <label className="block text-[10px] font-medium text-zinc-400 dark:text-slate-500 mb-1">{t("projects.phases")}</label>
                    <select value={addTaskPhaseId ?? ""} onChange={(e) => setAddTaskPhaseId(e.target.value || null)} className="w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100">
                      <option value="">{t("phase.unassigned")}</option>
                      {orderedPhases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                )}
                <div>
                    <label className="block text-[10px] font-medium text-zinc-400 dark:text-slate-500 mb-1">{t("assign.label")}</label>
                    <ContactEmailSuggestInput
                      value={newTaskAssignEmail}
                      onChange={handleNewTaskAssignInput}
                      placeholder={t("assign.placeholder")}
                      inputClassName={`w-full rounded border px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 ${
                        newTaskAssignedUser
                          ? "border-green-400 dark:border-green-600 focus:border-green-500 focus:ring-green-500"
                          : newTaskAssignError
                            ? "border-red-400 dark:border-red-600 focus:border-red-500 focus:ring-red-500"
                            : "border-zinc-300 dark:border-slate-600 focus:border-slate-700 dark:focus:border-slate-400 focus:ring-slate-700 dark:focus:ring-slate-400"
                      }`}
                      rightAdornment={
                        newTaskAssignedUser ? (
                          <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        ) : undefined
                      }
                    />
                    {newTaskAssignError && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{newTaskAssignError}</p>
                    )}
                </div>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => { setShowAddTask(false); setAddTaskPhaseId(null); setAddTaskMoreOpen(false); }} className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">{t("projects.cancel")}</button>
                <button onClick={() => void handleAddTask()} disabled={addingTask || !newTaskTitle.trim() || personalTaskCreateBlocked(user, selectedProject.id, projects)} className="rounded px-4 py-2 text-sm font-medium text-white disabled:opacity-60 transition-colors bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-700">{addingTask ? t("todos.adding") : t("projects.save")}</button>
              </div>
            </div>
          </ViewportOverlay>
        )}

        {convertModal && (
          <ViewportOverlay
            open
            onClose={() => { if (!convertSubmitting) setConvertModal(null); }}
            zClassName="z-[100]"
            closeOnBackdrop={!convertSubmitting}
          >
            <div
              className={sheetPanelClass(
                convertModalNarrow,
                "relative bg-white dark:bg-slate-900 rounded-lg shadow-2xl border border-zinc-200 dark:border-slate-700 w-full max-w-md mx-4 p-6 flex flex-col",
              )}
              onClick={(e) => e.stopPropagation()}
            >
              {convertStep === 1 ? (
                <>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-slate-100 mb-2">{t("projects.convertStep1Title")}</h3>
                  <p className="text-sm text-zinc-600 dark:text-slate-400 mb-4">{t("projects.convertStep1Body")}</p>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("projects.convertSubprojectName")}</label>
                  <input
                    value={convertSubName}
                    onChange={(e) => setConvertSubName(e.target.value.slice(0, 200))}
                    maxLength={200}
                    className="w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 mb-4"
                    autoFocus
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setConvertModal(null)} className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">{t("projects.cancel")}</button>
                    <button
                      type="button"
                      onClick={() => setConvertStep(2)}
                      disabled={!convertSubName.trim()}
                      className="rounded bg-slate-700 dark:bg-slate-600 px-4 py-2 text-sm font-medium text-white dark:text-slate-100 hover:bg-slate-800 disabled:opacity-50"
                    >
                      {t("projects.convertContinue")}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-slate-100 mb-3">{t("projects.convertStep2Title")}</h3>
                  <div className="space-y-3 mb-4">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input type="radio" name="taskMode" checked={convertTaskMode === "flat"} onChange={() => setConvertTaskMode("flat")} className="mt-1" />
                      <span className="text-sm text-zinc-800 dark:text-slate-200">{t("projects.convertTaskModeFlat")}</span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input type="radio" name="taskMode" checked={convertTaskMode === "tasks_as_phases"} onChange={() => setConvertTaskMode("tasks_as_phases")} className="mt-1" />
                      <span className="text-sm text-zinc-800 dark:text-slate-200">{t("projects.convertTaskModePhases")}</span>
                    </label>
                    {convertTaskMode === "tasks_as_phases" && (
                      <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 rounded px-2 py-1.5">{t("projects.convertPhasesWarning")}</p>
                    )}
                    {convertTaskMode === "tasks_as_phases" && (
                      <div className="pl-1 space-y-2 border-l-2 border-zinc-200 dark:border-slate-600 ml-1">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input type="radio" name="subMode" checked={convertSubtaskMode === "in_phase"} onChange={() => setConvertSubtaskMode("in_phase")} className="mt-1" />
                          <span className="text-sm text-zinc-700 dark:text-slate-300">{t("projects.convertSubtaskInPhase")}</span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input type="radio" name="subMode" checked={convertSubtaskMode === "unphased"} onChange={() => setConvertSubtaskMode("unphased")} className="mt-1" />
                          <span className="text-sm text-zinc-700 dark:text-slate-300">{t("projects.convertSubtaskUnphased")}</span>
                        </label>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setConvertStep(1)} disabled={convertSubmitting} className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">{t("projects.convertBack")}</button>
                    <button
                      type="button"
                      onClick={runConvertPhaseToSubproject}
                      disabled={convertSubmitting}
                      className="rounded bg-slate-700 dark:bg-slate-600 px-4 py-2 text-sm font-medium text-white dark:text-slate-100 hover:bg-slate-800 disabled:opacity-60"
                    >
                      {convertSubmitting ? "…" : t("projects.convertConfirm")}
                    </button>
                  </div>
                </>
              )}
            </div>
          </ViewportOverlay>
        )}

        {assigningTodo && (
          <ViewportOverlay
            open
            onClose={() => { if (!assignSubmitting) setAssigningTodo(null); }}
            zClassName="z-[100]"
            closeOnBackdrop={!assignSubmitting}
          >
            <div
              className={sheetPanelClass(
                assignTodoNarrow,
                "relative bg-white dark:bg-slate-900 rounded-lg shadow-2xl border border-zinc-200 dark:border-slate-700 w-full max-w-md mx-4 p-5",
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold text-zinc-900 dark:text-slate-100">{t("assign.label")}</h3>
              <p className="mt-1 text-sm text-zinc-600 dark:text-slate-400 truncate">
                {displayTodoTitle(assigningTodo.title, t("todos.untitled"))}
              </p>
              {assigningTodo.assignedTo && (
                <p className="mt-1 text-xs text-zinc-500 dark:text-slate-500">
                  {displayName(assigningTodo.assignedTo)}
                </p>
              )}
              <div className="mt-4">
                <ContactEmailSuggestInput
                  value={assignEmail}
                  onChange={handleAssignLookup}
                  placeholder={t("assign.placeholder")}
                  inputClassName={`w-full rounded border px-3 py-2 text-sm dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 ${
                    assignedUser
                      ? "border-green-400 dark:border-green-600 focus:border-green-500 focus:ring-green-500"
                      : assignError
                        ? "border-red-400 dark:border-red-600 focus:border-red-500 focus:ring-red-500"
                        : "border-zinc-300 dark:border-slate-600 focus:border-slate-700 dark:focus:border-slate-400 focus:ring-slate-700 dark:focus:ring-slate-400"
                  }`}
                  rightAdornment={
                    assignedUser ? (
                      <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    ) : undefined
                  }
                />
                {assignError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{assignError}</p>}
              </div>
              <div className="mt-5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!assigningTodo || assignSubmitting) return;
                    setAssignSubmitting(true);
                    try {
                      const updated = await updateTodo(assigningTodo.id, { assignedTo: null });
                      setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
                      setAssigningTodo(null);
                      setAssignEmail("");
                      setAssignedUser(null);
                      setAssignError(null);
                    } catch (err) {
                      toast.error(formatUserFacingError(err, "toast.genericError"));
                    } finally {
                      setAssignSubmitting(false);
                    }
                  }}
                  className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                  disabled={assignSubmitting}
                >
                  {t("phase.unassigned")}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAssigningTodo(null)}
                    className="rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                    disabled={assignSubmitting}
                  >
                    {t("cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={handleAssignSubmit}
                    disabled={!assignedUser || assignSubmitting}
                    className="rounded bg-slate-700 dark:bg-slate-600 px-3 py-2 text-sm font-medium text-white dark:text-slate-100 hover:bg-slate-800 dark:hover:bg-slate-500 disabled:opacity-50 transition-colors"
                  >
                    {assignSubmitting ? "…" : t("projects.save")}
                  </button>
                </div>
              </div>
            </div>
          </ViewportOverlay>
        )}

        <TaskEditModal
          todo={editingTodo}
          form={editForm}
          onFormChange={(updates) => setEditForm(f => ({ ...f, ...updates }))}
          onClose={closeTaskEditModal}
          saving={editAutoSaving}
          assignEmail={editAssignEmail}
          onAssignEmailChange={handleEditAssignLookup}
          assignedUser={editAssignedUser}
          assignError={editAssignError}
          onAssignLookup={() => {}}
          onClearAssign={() => setEditForm(f => ({ ...f, assignedTo: null }))}
          userDisplayName={displayName}
          onOpenSubtasks={openSubtaskModal}
          subtaskCount={editingTodo ? getSubtasks(editingTodo.id).length : 0}
          effortDefaults={user?.effortMinutes}
          currentUserUid={user?.uid}
          isTaskOwner={!editingTodo || editingTodo.userId === meUid}
          onAcceptDecline={editingTodo ? (status) => handleAcceptDeclineTask(editingTodo, status) : undefined}
          onSuggestedSlotChange={editingTodo && editingTodo.userId === meUid && editingTodo.assignedTo ? async (slot) => {
            try {
              const updated = await updateTodo(editingTodo.id, { suggestedSlot: slot });
              setProjectTodos((prev) => prev.map((td) => td.id === updated.id ? updated : td));
              setEditingTodo(updated);
              toast.success(slot ? t("schedule.suggestSlot") : t("schedule.clearSuggestion"));
            } catch { /* handled by API layer */ }
          } : undefined}
          onPersistTags={persistTaskTags}
          onTodoCommentsChanged={() => {
            getCommentCounts().then(setCommentCounts).catch(() => {});
          }}
          projects={projects}
          freeTierContentLocks={
            !!user && !!editingTodo && editingTodo.userId === user.uid && user.billingPlan === "free" && !user.earlyBird
          }
          onRequestDeleteTask={async (t) => {
            await closeTaskEditModal();
            handleDeleteTask(t);
          }}
          projectTasks={projectTodos}
          canUseDependencies={!!user?.entitlements?.integrations}
          customFieldDefs={selectedProject.customFieldDefs ?? []}
          canUseCustomFields={!!user?.entitlements?.integrations}
          canUseTimeTracking={!!user?.entitlements?.integrations}
          canUseMeet
          onTodoUpdated={(updated) => {
            setProjectTodos((prev) => prev.map((td) => (td.id === updated.id ? updated : td)));
            setEditingTodo(updated);
          }}
        />

        <TaskNoteModal
          note={taskNoteModal?.note ?? null}
          taskTitle={taskNoteModal?.taskTitle}
          linkedTodo={taskNoteModal?.todo ?? null}
          onClose={() => setTaskNoteModal(null)}
          onNoteUpdated={(updated) => {
            setTaskNoteModal((prev) => (prev ? { ...prev, note: updated } : prev));
          }}
        />

        <TaskBlockedModal
          open={!!blockedModal}
          taskTitle={blockedModal?.taskTitle ?? ""}
          blockers={blockedModal?.blockers ?? []}
          onClose={() => setBlockedModal(null)}
          onOpenBlocker={(id) => {
            const target = projectTodos.find((t) => t.id === id);
            setBlockedModal(null);
            if (target) openEdit(target);
          }}
        />

        <SubtaskModal
          parent={subtaskParent}
          onClose={() => setSubtaskParent(null)}
          onCreateSubtask={handleCreateSubtask}
          creating={subtaskSubmitting}
          existingSubtasks={subtaskParent ? getSubtasks(subtaskParent.id) : []}
          onCompleteSubtask={(sub) => handleTaskStatusChange(sub, sub.status === "completed" ? "active" : "completed")}
          onDeleteSubtask={(sub) => handleDeleteTask(sub)}
          onPromoteSubtask={handlePromoteSubtask}
          onReorderSubtasks={handleReorderSubtasks}
        />

        {phaseToDelete && (() => {
          const tasksCount = projectTodos.filter((td) => td.phaseId === phaseToDelete.id).length;
          return (
            <ViewportOverlay open onClose={() => setPhaseToDelete(null)} zClassName="z-[9998]">
              <div
                role="dialog"
                aria-modal="true"
                className={sheetPanelClass(
                  phaseDeleteNarrow,
                  "relative bg-white dark:bg-slate-800 rounded-lg shadow-xl max-w-md w-full mx-4 p-6",
                )}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">
                  {t("phase.delete")}
                </h2>
                <p className="mt-1 text-sm font-medium text-zinc-700 dark:text-slate-300">
                  {phaseToDelete.name}
                </p>
                <p className="mt-2 text-sm text-zinc-600 dark:text-slate-400">
                  {tasksCount > 0
                    ? t("phase.deleteConfirmMessage")
                    : t("phase.deleteNoTasks")}
                </p>
                <div className={`mt-6 grid gap-3 ${tasksCount > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
                  <button
                    type="button"
                    onClick={() => setPhaseToDelete(null)}
                    className="px-4 py-2 text-sm rounded-md border border-zinc-300 dark:border-slate-600
                      text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-700 transition-colors text-center"
                  >
                    {t("cancel")}
                  </button>
                  {tasksCount > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => executeDeletePhase("move")}
                        className="px-4 py-2 text-sm rounded-md text-white bg-blue-600 hover:bg-blue-700 transition-colors
                          focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 text-center"
                      >
                        {t("phase.deleteMoveTasks")}
                      </button>
                      <button
                        type="button"
                        onClick={() => executeDeletePhase("delete")}
                        className="px-4 py-2 text-sm rounded-md text-white bg-red-600 hover:bg-red-700 transition-colors
                          focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 text-center"
                      >
                        {t("phase.deleteDeleteTasks")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => executeDeletePhase("move")}
                      className="px-4 py-2 text-sm rounded-md text-white bg-red-600 hover:bg-red-700 transition-colors
                        focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 text-center"
                    >
                      {t("phase.delete")}
                    </button>
                  )}
                </div>
              </div>
            </ViewportOverlay>
          );
        })()}

        <ConfirmDialog
          open={!!projectArchiveConfirm}
          title={projectArchiveConfirm?.title ?? ""}
          message={projectArchiveConfirm?.message ?? ""}
          onConfirm={() => projectArchiveConfirm?.action()}
          onCancel={() => setProjectArchiveConfirm(null)}
          variant="warning"
          confirmLabel={t("projects.archive")}
        />

        <ConfirmDialog
          open={schedulePromptId !== null}
          title={t("schedule.promptTitle")}
          message={t("schedule.promptBody")}
          variant="primary"
          confirmLabel={t("schedule.promptConfirm")}
          cancelLabel={t("schedule.notNow")}
          onCancel={() => setSchedulePromptId(null)}
          onConfirm={() => {
            if (schedulePromptId) {
              const todo = projectTodos.find((td) => td.id === schedulePromptId) ?? null;
              if (todo) setSchedulePickerTodo(todo);
            }
            setSchedulePromptId(null);
          }}
        />

        <PageScheduleModal
          todo={schedulePickerTodo}
          projects={projects}
          onClose={() => setSchedulePickerTodo(null)}
          onBooked={handleScheduleUpdate}
          analyticsSource="project"
        />

        <DeleteTaskDialog
          open={!!taskToDelete}
          taskTitle={taskToDelete?.title ?? ""}
          subtaskCount={taskToDelete ? getSubtasks(taskToDelete.id).length : 0}
          onCancel={() => setTaskToDelete(null)}
          onDeleteAndPromote={() => executeDeleteTask("promote")}
          onDeleteAll={() => executeDeleteTask("deleteAll")}
        />

        <DashboardImportModal
          open={importChoiceOpen}
          onClose={() => setImportChoiceOpen(false)}
          onTasksFile={(f) => setTaskImportFile(f)}
          onImportProject={() => router.push("/projects/import")}
        />
        <TaskImportModal
          file={taskImportFile}
          open={taskImportFile !== null}
          onClose={() => setTaskImportFile(null)}
          onSuccess={() => {
            onTaskImportSuccess?.();
            void refreshProject(selectedProject.id);
          }}
        />

        <TaskMoveConstraintModal
          state={moveModal}
          onClose={() => setMoveModal(null)}
          t={t}
        />

        {detailTab === "gantt" && editingPhaseId && (
          <ViewportOverlay open onClose={() => setEditingPhaseId(null)} zClassName="z-[200]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="gantt-phase-edit-title"
              className={sheetPanelClass(
                ganttPhaseEditNarrow,
                "relative w-full max-w-md rounded-lg border border-zinc-200 bg-white p-4 shadow-xl dark:border-slate-600 dark:bg-slate-900",
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="gantt-phase-edit-title" className="text-sm font-semibold text-zinc-900 dark:text-slate-100">
                {t("phase.edit")}
              </h2>
              <div className="mt-3 flex flex-col gap-2">
                <input
                  value={editPhaseName}
                  onChange={(e) => setEditPhaseName(e.target.value)}
                  className="rounded border border-zinc-300 dark:border-slate-600 px-2 py-1.5 text-sm dark:bg-slate-800 dark:text-slate-100"
                  placeholder={t("phase.name")}
                />
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={editPhaseStart}
                    onChange={(e) => setEditPhaseStart(e.target.value)}
                    min={parentDateRange.start ?? undefined}
                    max={parentDateRange.end ?? undefined}
                    className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-2 py-1.5 text-sm dark:bg-slate-800 dark:text-slate-100"
                  />
                  <input
                    type="date"
                    value={editPhaseEnd}
                    onChange={(e) => setEditPhaseEnd(e.target.value)}
                    min={parentDateRange.start ?? undefined}
                    max={parentDateRange.end ?? undefined}
                    className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-2 py-1.5 text-sm dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="mt-4 flex gap-2 justify-end">
                <button
                  type="button"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-slate-600"
                  onClick={() => setEditingPhaseId(null)}
                >
                  {t("cancel")}
                </button>
                <button
                  type="button"
                  className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white dark:bg-slate-600"
                  onClick={() => void handleSavePhase()}
                >
                  {t("edit.save")}
                </button>
              </div>
            </div>
          </ViewportOverlay>
        )}
      </div>
    </AppShell>
  );
}
