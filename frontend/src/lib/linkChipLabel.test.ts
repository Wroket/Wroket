import { describe, expect, it } from "vitest";

import {
  isRawUrlLinkText,
  linkChipFaviconUrl,
  linkChipLabel,
} from "./linkChipLabel";

describe("linkChipLabel", () => {
  it("returns hostname and truncated path", () => {
    expect(linkChipLabel("https://www.example.com/")).toBe("example.com");
    expect(linkChipLabel("https://drive.google.com/drive/u/0/folders/abc")).toBe(
      "drive.google.com/drive/u/0/folders/abc",
    );
    const long = linkChipLabel(
      "https://example.com/very/long/path/that/should/be/truncated/somewhere",
      24,
    );
    expect(long.startsWith("example.com/")).toBe(true);
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThanOrEqual("example.com/".length + 24);
  });
});

describe("isRawUrlLinkText", () => {
  it("detects URL-like link text", () => {
    expect(isRawUrlLinkText("https://example.com/x", "https://example.com/x")).toBe(true);
    expect(isRawUrlLinkText("Docs folder", "https://example.com/x")).toBe(false);
  });
});

describe("linkChipFaviconUrl", () => {
  it("builds google favicon URL", () => {
    expect(linkChipFaviconUrl("https://github.com/org/repo")).toContain(
      "domain=github.com",
    );
    expect(linkChipFaviconUrl("not-a-url")).toBeNull();
  });
});
