/**
 * Multer single-file upload for attachments; LIMIT_FILE_SIZE → structured 422.
 */
import multer from "multer";
import type { RequestHandler } from "express";

import { MAX_ATTACHMENT_FILE_SIZE } from "../services/attachmentMime";
import { UnprocessableEntityError } from "../utils/errors";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_FILE_SIZE },
});

/**
 * Wrap multer.single so oversize files become ATTACHMENT_TOO_LARGE (422), not 500.
 */
export const attachmentSingleUpload: RequestHandler = (req, res, next) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      next(
        new UnprocessableEntityError(
          "Fichier trop volumineux (max 5 Mo)",
          "ATTACHMENT_TOO_LARGE",
        ),
      );
      return;
    }
    next(err as Error | undefined);
  });
};
