import { describe, it, expect } from "vitest";
import { checkBytes, checkConfigLimits, countElements, resolveLimits } from "../src/limits.js";

const OFF = { maxCanvasWidth: 0, maxCanvasHeight: 0, maxElements: 0, maxBytes: 0 };

describe("resolveLimits", () => {
  it("defaults to every limit off", () => {
    expect(resolveLimits({})).toEqual(OFF);
  });

  it("parses positive integers and ignores junk", () => {
    expect(
      resolveLimits({
        NAKKAS_MAX_CANVAS_WIDTH: "1600",
        NAKKAS_MAX_CANVAS_HEIGHT: "900",
        NAKKAS_MAX_ELEMENTS: "300",
        NAKKAS_MAX_BYTES: "2097152",
      })
    ).toEqual({ maxCanvasWidth: 1600, maxCanvasHeight: 900, maxElements: 300, maxBytes: 2097152 });
    expect(resolveLimits({ NAKKAS_MAX_ELEMENTS: "nope" }).maxElements).toBe(0);
    expect(resolveLimits({ NAKKAS_MAX_ELEMENTS: "-5" }).maxElements).toBe(0);
  });
});

describe("countElements", () => {
  it("counts pattern expansions", () => {
    expect(
      countElements([
        { type: "rect", width: 10, height: 10 } as never,
        { type: "grid-group", cols: 3, rows: 4, child: { type: "circle", r: 1 } } as never,
      ])
    ).toBe(1 + 1 + 12);
  });
});

describe("checkConfigLimits", () => {
  const config = { canvas: { width: 2000, height: 1000 }, elements: [{ type: "rect" } as never] };

  it("passes when the limits are off", () => {
    expect(checkConfigLimits(config, OFF)).toBeNull();
  });

  it("names the width, height and element limits", () => {
    expect(checkConfigLimits(config, { ...OFF, maxCanvasWidth: 100 })).toContain("canvas.width");
    expect(checkConfigLimits(config, { ...OFF, maxCanvasHeight: 100 })).toContain("canvas.height");
    expect(checkConfigLimits(config, { ...OFF, maxElements: 0 })).toBeNull();
    expect(checkConfigLimits(config, { ...OFF, maxElements: 1 })).toBeNull();
  });

  it("does not check CSS-string canvas sizes", () => {
    expect(
      checkConfigLimits({ canvas: { width: "100%", height: "100%" }, elements: [] }, {
        ...OFF,
        maxCanvasWidth: 10,
      })
    ).toBeNull();
  });
});

describe("checkBytes", () => {
  it("passes when off and names the limit when exceeded", () => {
    expect(checkBytes(10_000_000, OFF)).toBeNull();
    expect(checkBytes(10, { ...OFF, maxBytes: 5 })).toContain("NAKKAS_MAX_BYTES");
  });
});
