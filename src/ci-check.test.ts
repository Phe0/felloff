import { describe, expect, it } from "vitest";

// Intentionally failing test to verify CI catches failures. Do not merge.
describe("CI sanity check", () => {
  it("fails on purpose", () => {
    expect(1 + 1).toBe(3);
  });
});
