import { Router } from "express";

import { uploadAttachment, getAttachments, downloadAttachment, removeAttachment } from "../controllers/attachmentController";
import { requireAuth } from "../middlewares/requireAuth";
import { attachmentSingleUpload } from "../middlewares/attachmentUpload";

const attachmentRoutes = Router();

attachmentRoutes.use(requireAuth);

attachmentRoutes.post("/:todoId", attachmentSingleUpload, uploadAttachment);
attachmentRoutes.get("/:todoId", getAttachments);
attachmentRoutes.get("/:todoId/:attachmentId", downloadAttachment);
attachmentRoutes.delete("/:todoId/:attachmentId", removeAttachment);

export default attachmentRoutes;
