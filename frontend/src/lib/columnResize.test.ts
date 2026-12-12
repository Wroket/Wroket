import { describe, expect, it } from "vitest";

import {
  clampColumnWidth,
  sanitizeColumnWidths,
  taskColumnWidthCssVars,
} from "./columnResize";

describe("clampColumnWidth", () => {
  it("clamps into [min, max] and rounds", () => {
    expect(clampColumnWidth(10, 64, 480)).toBe(64);
    expect(clampColumnWidth(999, 64, 480)).toBe(480);
    expect(clampColumnWidth(100.6, 64, 480)).toBe(101);
  });

  it("falls back to min for non-finite", () => {
    expect(clampColumnWidth(Number.NaN, 80, 200)).toBe(80);
  });
});

describe("sanitizeColumnWidths", () => {
  it("keeps finite positive numbers and drops junk", () => {
    expect(
      sanitizeColumnWidths({
        actions: 168,
        title: -1,
        effort: "96",
        priority: 96.2,
        skip: null,
      }),
    ).toEqual({ actions: 168, priority: 96 });
  });

  it("filters by allowed set when provided", () => {
    expect(
      sanitizeColumnWidths({ actions: 100, ghost: 50 }, new Set(["actions"])),
    ).toEqual({ actions: 100 });
  });
});

describe("taskColumnWidthCssVars", () => {
  it("maps ids to --tl-w-* px vars", () => {
    expect(taskColumnWidthCssVars({ actions: 168, effort: 96 })).toEqual({
      "--tl-w-actions": "168px",
      "--tl-w-effort": "96px",
    });
  });
});
