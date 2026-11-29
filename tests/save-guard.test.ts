import { describe, it, expect } from "vitest";
import { inspectSvg, sanitizeByDefault } from "../src/save-guard.js";
import { SVGConfigSchema } from "../src/schemas/config.js";
import { renderSVG } from "../src/renderer/svg-renderer.js";

const CLEAN = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">
  <defs><linearGradient id="g"><stop offset="0" stop-color="#000"/></linearGradient></defs>
  <rect width="10" height="10" fill="url(#g)"/>
</svg>`;

describe("inspectSvg", () => {
  it("passes clean nakkas output", () => {
    const svg = renderSVG(
      SVGConfigSchema.parse({
        canvas: { width: 100, height: 100 },
        elements: [{ type: "circle", cx: 50, cy: 50, r: 20, fill: "#1f4e79" }],
      })
    );
    expect(inspectSvg(svg)).toEqual([]);
    expect(inspectSvg(CLEAN)).toEqual([]);
  });

  it("rejects script, handlers and banned elements", () => {
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)).toHaveLength(1);
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect onload="x()"/></svg>`)[0].reason).toContain("event-handler");
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>`)).toHaveLength(1);
  });

  it("allows same-document and image-data hrefs, rejects external ones", () => {
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><use href="#x"/></svg>`)).toEqual([]);
    expect(
      inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AA"/></svg>`)
    ).toEqual([]);
    const external = inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/a.png"/></svg>`);
    expect(external[0].reason).toContain("outside the document");
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="https://example.com/a.png"/></svg>`)).toHaveLength(1);
  });

  it("checks <style> for imports and external urls", () => {
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:url(#g)}</style></svg>`)).toEqual([]);
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://x/y.css);</style></svg>`)[0].reason).toContain("@import");
    expect(inspectSvg(`<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:url(https://x/y)}</style></svg>`)[0].reason).toContain("url(");
  });

  it("rejects animate targeting href or an event handler", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" to="https://x"/></svg>`;
    expect(inspectSvg(svg)[0].reason).toContain("may not target");
  });

  it("reports malformed XML", () => {
    expect(inspectSvg("<svg><rect></svg>")[0].reason).toContain("not well-formed");
  });
});

describe("sanitizeByDefault", () => {
  it("reads NAKKAS_SANITIZE", () => {
    expect(sanitizeByDefault({})).toBe(false);
    expect(sanitizeByDefault({ NAKKAS_SANITIZE: "1" })).toBe(true);
    expect(sanitizeByDefault({ NAKKAS_SANITIZE: "true" })).toBe(true);
    expect(sanitizeByDefault({ NAKKAS_SANITIZE: "0" })).toBe(false);
  });
});
