import { describe, expect, it } from "vitest";

import {
  blobToAttachmentFile,
  isGoogleNativeMime,
  mimeFromName,
} from "./common";

describe("isGoogleNativeMime", () => {
  it("detects Google Apps MIME types", () => {
    expect(isGoogleNativeMime("application/vnd.google-apps.document")).toBe(true);
    expect(isGoogleNativeMime("application/pdf")).toBe(false);
    expect(isGoogleNativeMime(null)).toBe(false);
  });
});

describe("mimeFromName attachments", () => {
  it("maps common attachment extensions", () => {
    expect(mimeFromName("a.pdf")).toBe("application/pdf");
    expect(mimeFromName("a.docx")).toContain("wordprocessingml");
    expect(mimeFromName("a.zip")).toBe("application/zip");
  });
});

describe("blobToAttachmentFile", () => {
  it("builds a File with inferred type", () => {
    const f = blobToAttachmentFile(new Blob(["x"]), "note.txt");
    expect(f.name).toBe("note.txt");
    expect(f.type).toBe("text/plain");
  });
});
