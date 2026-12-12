import { describe, expect, it, vi } from "vitest";

import { takeUpToCapacity, uploadSequentially } from "./uploadQueue";

describe("takeUpToCapacity", () => {
  it("caps and reports overflow", () => {
    const files = [new File(["a"], "a.txt"), new File(["b"], "b.txt"), new File(["c"], "c.txt")];
    const { selected, overflow } = takeUpToCapacity(files, 2);
    expect(selected).toHaveLength(2);
    expect(overflow).toBe(1);
  });
});

describe("uploadSequentially", () => {
  it("uploads in order and collects errors", async () => {
    const files = [new File(["1"], "1.txt"), new File(["2"], "2.txt"), new File(["3"], "3.txt")];
    const progress: number[] = [];
    const { results, errors } = await uploadSequentially(
      files,
      async (file, i) => {
        if (i === 1) throw new Error("boom");
        return file.name;
      },
      (done) => progress.push(done),
    );
    expect(results).toEqual(["1.txt", "3.txt"]);
    expect(errors).toHaveLength(1);
    expect(progress).toEqual([1, 2, 3]);
  });
});
