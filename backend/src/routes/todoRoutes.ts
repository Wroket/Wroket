import { Router } from "express";

import multer from "multer";

import {
  archived, assigned, create, list, getOne, remove, purgeAllArchived, update, move, getComments, postComment, removeComment, editCommentHandler,
  toggleReactionHandler, commentCounts, attachmentCounts, exportTodos, importTodos, previewTaskImport, confirmTaskImport, taskActivity, reorderTodos,
} from "../controllers/todoController";
import {
  addManualSession,
  getMyActiveTimer,
  listTodoTimeSessions,
  startTimer,
  stopMyActiveTimer,
  stopTimer,
} from "../controllers/timeSessionController";
import {
  createTodoShareLinkHandler,
  listTodoShareLinks,
  revokeTodoShareLinkHandler,
} from "../controllers/taskShareController";
import { requireAuth } from "../middlewares/requireAuth";
import { noStoreCache } from "../middlewares/noStoreCache";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const todoRoutes = Router();

todoRoutes.use(requireAuth);
todoRoutes.use(noStoreCache);

todoRoutes.get("/", list);
todoRoutes.get("/assigned", assigned);
todoRoutes.get("/archived", archived);
todoRoutes.delete("/archived/all", purgeAllArchived);
todoRoutes.get("/comment-counts", commentCounts);
todoRoutes.get("/attachment-counts", attachmentCounts);
todoRoutes.get("/export", exportTodos);
todoRoutes.post("/import/preview", upload.single("file"), previewTaskImport);
todoRoutes.post("/import/confirm", confirmTaskImport);
todoRoutes.post("/import", upload.single("file"), importTodos);
todoRoutes.post("/", create);
todoRoutes.put("/reorder", reorderTodos);
todoRoutes.get("/time-sessions/active", getMyActiveTimer);
todoRoutes.post("/time-sessions/stop", stopMyActiveTimer);
todoRoutes.get("/:id", getOne);
todoRoutes.post("/:id/move", move);
todoRoutes.put("/:id", update);
todoRoutes.delete("/:id", remove);
todoRoutes.get("/:id/share-links", listTodoShareLinks);
todoRoutes.post("/:id/share-links", createTodoShareLinkHandler);
todoRoutes.delete("/:id/share-links/:linkId", revokeTodoShareLinkHandler);
todoRoutes.get("/:id/time-sessions", listTodoTimeSessions);
todoRoutes.post("/:id/time-sessions/start", startTimer);
todoRoutes.post("/:id/time-sessions/stop", stopTimer);
todoRoutes.post("/:id/time-sessions/manual", addManualSession);
todoRoutes.get("/:id/activity", taskActivity);
todoRoutes.get("/:id/comments", getComments);
todoRoutes.post("/:id/comments", postComment);
todoRoutes.put("/:id/comments/:commentId", editCommentHandler);
todoRoutes.delete("/:id/comments/:commentId", removeComment);
todoRoutes.post("/:id/comments/:commentId/reactions", toggleReactionHandler);

export default todoRoutes;
