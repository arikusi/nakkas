/**
 * Machine-readable description of the SVGConfig language.
 *
 * Exposed to MCP clients as the `describe_config` tool so a model can fetch the
 * field reference on demand instead of discovering it through validation
 * errors. Kept as a hand-written reference (not generated) because ordering and
 * emphasis matter to a reader; `tests/describe.test.ts` guards against element
 * types being added to the schema without appearing here.
 */

export const ELEMENT_TYPES = [
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "image",
  "text",
  "textPath",
  "group",
  "use",
  "radial-group",
  "arc-group",
  "grid-group",
  "scatter-group",
  "path-group",
  "parametric",
] as const;

const CANVAS = `## canvas (required)
{ "width": 800, "height": 400, "viewBox": "0 0 800 400", "background": "#111111" }
- width/height: number, or a CSS size string such as "100%".
- viewBox: optional; "minX minY width height".
- background: hex, or "transparent" (the default).`;

const DEFS = `## defs (optional)
- gradients: [{ "type": "linearGradient" | "radialGradient", "id": "g1", "stops": [{ "offset": 0, "color": "#1f4e79" }] }]
  - offset is a number 0-1. Colors are hex (#rrggbb or #rrggbbaa).
- filters: [{ "type": "preset", "id": "glow1", "preset": "glow", "stdDeviation": 8, "color": "#ff00ff" }]
  - presets: glow, neon, blur, drop-shadow, glitch, grayscale, sepia, invert, saturate, hue-rotate, chromatic-aberration, noise, outline, inner-shadow, emboss.
- clipPaths, masks, patterns (tile fills), markers (arrowheads: triangle, arrow, circle, square, diamond, bar), symbols, paths (for textPath).
- Every url(#id) must point at an id defined here or on an element. Duplicate ids are an error.`;

const ELEMENTS = `## elements (required)
Every element needs "type". Shared visual fields:
  id, cssClass, fill, stroke, strokeWidth, strokeDasharray, strokeDashoffset,
  opacity, filter ("url(#id)"), clipPath ("url(#id)"), transform ("translate(10,10) rotate(45)"),
  transformBox ("fill-box" | "view-box" | "stroke-box"), transformOrigin ("center"),
  smilAnimations.

Types and their required fields:
- rect: width, height (x/y default 0; rx/ry for rounded corners)
- circle: r (cx/cy default 0)
- ellipse: rx, ry
- line: x1, y1, x2, y2
- polyline / polygon: points ("10,20 50,80 90,20")
- path: d (full SVG path commands)
- image: href (URL or data:image/... URI), width, height
- text: content (NOT "text"), e.g. {"type":"text","x":100,"y":50,"content":"Hello","fontSize":24,"textAnchor":"middle"}
- textPath: pathId, text (here the field IS "text")
- group: children (shapes/text/use, no nested groups)
- use: href ("#elementId")
- radial-group / arc-group / grid-group / scatter-group / path-group: ONE "child" element drawn at the local origin; see the render_svg description for the placement fields
- parametric: fn (rose, heart, lissajous, spiral, star, superformula, epitrochoid, hypotrochoid, wave)

Text uses "content"; textPath uses "text". Gradient/filter colors must be hex.`;

const ANIMATIONS = `## animations (optional)
CSS @keyframes:
[{
  "name": "pulse",
  "duration": "2s",
  "iterationCount": "infinite",
  "direction": "alternate",
  "keyframes": [
    { "offset": "from", "properties": { "opacity": "0.3", "transform": "scale(0.9)" } },
    { "offset": "to",   "properties": { "opacity": "1",   "transform": "scale(1.1)" } }
  ]
}]
- Target an element with cssClass = animation name.
- For transform animations set transformBox: "fill-box" and transformOrigin: "center" on the element.
- offset: "from"/"to" or a number 0-100 (not "0%"/"100%").
- Animatable CSS properties: opacity, fill, stroke, transform, filter, clip-path,
  stroke-dasharray, stroke-dashoffset, font-size, letter-spacing.

SMIL (inline on an element, for what CSS cannot do):
  { "kind": "animateTransform", "type": "rotate", "from": "0 100 100", "to": "360 100 100", "dur": "3s" }
  { "kind": "animateMotion", "path": "M 0 0 C ...", "dur": "4s", "rotate": "auto" }
  { "kind": "animate", "attributeName": "d", "from": "...", "to": "...", "dur": "2s" }  // path morph; identical command counts
- output.frames samples CSS keyframes only. SMIL shows its base state in previews.`;

const OUTPUT = `## output (response shape, optional)
{ "svg": false, "preview": true, "previewWidth": 800, "minify": false, "frames": 4 }
- svg: true includes the SVG text in the response (off by default; the artifact id covers preview/save).
- preview: false skips the PNG preview.
- previewWidth: preview scale in pixels.
- minify: true collapses whitespace in the stored/saved SVG.
- frames: 2-10 replaces the preview with one filmstrip image sampling the CSS
  animations at N times. Use it to verify motion; a single preview is t=0.`;

const EXAMPLE = `## minimal example
{
  "canvas": { "width": 320, "height": 180, "background": "#ffffff" },
  "elements": [
    { "type": "rect", "x": 0, "y": 140, "width": 320, "height": 40, "fill": "#e8e8e8" },
    { "type": "circle", "cssClass": "pulse", "cx": 60, "cy": 120, "r": 16,
      "fill": "#1f4e79", "transformBox": "fill-box", "transformOrigin": "center" },
    { "type": "path", "d": "M 100 120 L 260 120", "stroke": "#b45309", "strokeWidth": 3,
      "strokeDasharray": "160", "strokeDashoffset": "160", "cssClass": "draw" }
  ],
  "animations": [
    { "name": "pulse", "duration": "1.6s", "iterationCount": "infinite", "direction": "alternate",
      "keyframes": [
        { "offset": "from", "properties": { "transform": "scale(0.85)" } },
        { "offset": "to",   "properties": { "transform": "scale(1.15)" } }
      ] },
    { "name": "draw", "duration": "1.2s", "iterationCount": "1", "fillMode": "forwards",
      "keyframes": [
        { "offset": "from", "properties": { "strokeDashoffset": "160" } },
        { "offset": "to",   "properties": { "strokeDashoffset": "0" } }
      ] }
  ]
}`;

const SECTIONS = {
  canvas: CANVAS,
  defs: DEFS,
  elements: ELEMENTS,
  animations: ANIMATIONS,
  output: OUTPUT,
  example: EXAMPLE,
} as const;

export type DescribeSection = keyof typeof SECTIONS | "all";

/**
 * Return the requested part of the SVGConfig reference. `all` returns every
 * section plus the example; an unknown section also returns `all` rather than
 * failing a read-only lookup.
 */
export function describeConfig(section: DescribeSection = "all"): string {
  if (section !== "all" && section in SECTIONS) {
    return SECTIONS[section];
  }
  return [CANVAS, DEFS, ELEMENTS, ANIMATIONS, OUTPUT, EXAMPLE].join("\n\n");
}
