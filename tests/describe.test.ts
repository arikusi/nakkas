import { describe, it, expect } from "vitest";
import { describeConfig, ELEMENT_TYPES } from "../src/describe.js";

describe("describeConfig", () => {
  it("returns every section", () => {
    const text = describeConfig("all");
    for (const heading of ["## canvas", "## defs", "## elements", "## animations", "## output", "## minimal example"]) {
      expect(text).toContain(heading);
    }
  });

  it("names every element type", () => {
    const text = describeConfig("elements");
    for (const type of ELEMENT_TYPES) {
      expect(text).toContain(type);
    }
  });

  it("documents the motion-verification and field-name traps", () => {
    const text = describeConfig("all");
    expect(text).toContain("frames");
    expect(text).toContain('content (NOT "text")');
    expect(text).toContain("transformBox");
  });

  it("returns a single section on request and falls back to all", () => {
    expect(describeConfig("canvas")).not.toContain("## elements");
    expect(describeConfig("nope" as never)).toContain("## elements");
  });
});
