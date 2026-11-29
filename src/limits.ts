/**
 * Optional render limits for server deployments.
 *
 * Off by default (0), so existing local users see no behaviour change. Each
 * limit is enabled by setting its environment variable to a positive integer:
 *
 *   NAKKAS_MAX_CANVAS_WIDTH    px
 *   NAKKAS_MAX_CANVAS_HEIGHT   px
 *   NAKKAS_MAX_ELEMENTS        counted after pattern expansion
 *   NAKKAS_MAX_BYTES           serialized SVG size
 *
 * Limits are read once at module load. They are a deployment policy, not part
 * of the config language, so a model cannot raise them from the request.
 */

import type { AnyElement } from "./schemas/config.js";

export interface RenderLimits {
  /** 0 disables the limit. */
  maxCanvasWidth: number;
  maxCanvasHeight: number;
  maxElements: number;
  maxBytes: number;
}

function positiveInt(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function resolveLimits(env: NodeJS.ProcessEnv = process.env): RenderLimits {
  return {
    maxCanvasWidth: positiveInt(env.NAKKAS_MAX_CANVAS_WIDTH),
    maxCanvasHeight: positiveInt(env.NAKKAS_MAX_CANVAS_HEIGHT),
    maxElements: positiveInt(env.NAKKAS_MAX_ELEMENTS),
    maxBytes: positiveInt(env.NAKKAS_MAX_BYTES),
  };
}

/** Count all elements recursively (including pattern expansions). */
export function countElements(elements: AnyElement[]): number {
  return elements.reduce((sum, el) => {
    if (el.type === "group") return sum + 1 + countElements(el.children as AnyElement[]);
    if (el.type === "radial-group") return sum + 1 + el.count;
    if (el.type === "arc-group") return sum + 1 + el.count;
    if (el.type === "grid-group") return sum + 1 + el.cols * el.rows;
    if (el.type === "scatter-group") return sum + 1 + el.count;
    if (el.type === "path-group") return sum + 1 + el.count;
    return sum + 1;
  }, 0);
}

function overLimit(actual: number, limit: number): boolean {
  return limit > 0 && actual > limit;
}

/**
 * Return a human-readable violation for a parsed config, or `null` when it is
 * within the limits. Canvas sizes expressed as CSS strings ("100%") cannot be
 * checked and are left to the renderer.
 */
export function checkConfigLimits(
  config: { canvas: { width: number | string; height: number | string }; elements: AnyElement[] },
  limits: RenderLimits
): string | null {
  const width = typeof config.canvas.width === "number" ? config.canvas.width : undefined;
  const height = typeof config.canvas.height === "number" ? config.canvas.height : undefined;
  if (width !== undefined && overLimit(width, limits.maxCanvasWidth)) {
    return `canvas.width is ${width}px, over the ${limits.maxCanvasWidth}px limit (NAKKAS_MAX_CANVAS_WIDTH).`;
  }
  if (height !== undefined && overLimit(height, limits.maxCanvasHeight)) {
    return `canvas.height is ${height}px, over the ${limits.maxCanvasHeight}px limit (NAKKAS_MAX_CANVAS_HEIGHT).`;
  }
  const elements = countElements(config.elements);
  if (overLimit(elements, limits.maxElements)) {
    return `the config expands to ${elements} elements, over the ${limits.maxElements}-element limit (NAKKAS_MAX_ELEMENTS).`;
  }
  return null;
}

/** Return a human-readable violation for a serialized SVG, or `null`. */
export function checkBytes(bytes: number, limits: RenderLimits): string | null {
  if (!overLimit(bytes, limits.maxBytes)) return null;
  return `the SVG is ${bytes} bytes, over the ${limits.maxBytes}-byte limit (NAKKAS_MAX_BYTES).`;
}
