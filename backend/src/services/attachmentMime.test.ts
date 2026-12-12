import { describe, expect, it } from "vitest";

import { normalizeAttachmentMime } from "./attachmentMime";

describe("normalizeAttachmentMime", () => {
  it("accepts canonical MIME types", () => {
    expect(normalizeAttachmentMime("application/pdf", "x.pdf")).toBe("application/pdf");
    expect(normalizeAttachmentMime("image/png", "x.png")).toBe("image/png");
  });

  it("aliases Windows zip MIME", () => {
    expect(normalizeAttachmentMime("application/x-zip-compressed", "a.zip")).toBe("application/zip");
    expect(normalizeAttachmentMime("application/x-zip", "a.zip")).toBe("application/zip");
  });

  it("resolves empty / octet-stream via whitelist extension", () => {
    expect(normalizeAttachmentMime("", "notes.docx")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(normalizeAttachmentMime("application/octet-stream", "data.zip")).toBe("application/zip");
  });

  it("rejects unknown types", () => {
    expect(normalizeAttachmentMime("application/x-msdownload", "evil.exe")).toBeNull();
    expect(normalizeAttachmentMime("application/octet-stream", "evil.exe")).toBeNull();
  });
});
