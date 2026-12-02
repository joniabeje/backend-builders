// Lab 9: cn merges class names and lets later Tailwind classes win.
import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { cn } from "./utils";

describe("cn", () => {
  it("joins truthy class names and drops falsy ones", () => {
    const hidden = false;
    assert.equal(cn("p-2", hidden && "hidden", undefined, "text-sm"), "p-2 text-sm");
  });

  it("keeps the last of two conflicting Tailwind classes", () => {
    assert.equal(cn("p-2", "p-4"), "p-4");
  });
});
