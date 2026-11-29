/**
 * Save-time guard for content that did not come from render_svg.
 *
 * `render_svg` output is safe by construction (the schema cannot express a
 * script or an event handler). The `save.content` input can be any SVG string,
 * and an `image.href` can point at an external URL — both are fine for a local
 * file on the author's own machine, but a deployment that serves the saved file
 * needs a way to refuse them.
 *
 * Enabled per call (`save({sanitize:true})`) or by `NAKKAS_SANITIZE=1`. It
 * rejects rather than rewrites: a silently altered design is worse than a clear
 * error naming the offending node.
 */

import { SaxesParser } from "saxes";

export interface SvgIssue {
  /** Element path, e.g. "/svg/g/script". */
  path: string;
  reason: string;
}

const BANNED_ELEMENTS = new Set(["script", "handler", "iframe", "stylesheet", "foreignobject"]);

function isSafeHref(value: string): boolean {
  const href = value.trim();
  if (href === "") return true;
  if (href.startsWith("#")) return true;
  return /^data:image\/(png|jpe?g|gif|webp|avif)(;|,)/i.test(href);
}

function unsafeCss(css: string): string | null {
  if (/@import\b/i.test(css)) return "CSS @import is not allowed";
  if (/\bexpression\s*\(/i.test(css)) return "CSS expression() is not allowed";
  const url = /url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi;
  for (let match = url.exec(css); match !== null; match = url.exec(css)) {
    const target = (match[2] ?? "").trim();
    if (target.startsWith("#")) continue; // same-document fragment
    if (/^data:font\//i.test(target)) continue; // @font-face, as MediaWiki allows
    return `CSS url(${target}) is not a same-document fragment`;
  }
  return null;
}

/**
 * Inspect an SVG string and return every construct a served document must not
 * contain. An empty array means the content is safe to serve.
 */
export function inspectSvg(content: string): SvgIssue[] {
  const issues: SvgIssue[] = [];
  const stack: string[] = [];
  let styleDepth = 0;
  let stylePath = "/";
  let styleText = "";

  const add = (path: string, reason: string): void => {
    if (!issues.some((issue) => issue.path === path && issue.reason === reason)) {
      issues.push({ path, reason });
    }
  };

  const parser = new SaxesParser();

  parser.on("error", (error) => {
    add("/", `not well-formed XML: ${error.message}`);
  });

  parser.on("opentag", (tag) => {
    stack.push(tag.name);
    const path = `/${stack.join("/")}`;

    if (BANNED_ELEMENTS.has(tag.name.toLowerCase())) {
      add(path, `<${tag.name}> is not allowed in a served SVG`);
    }

    if (tag.name.toLowerCase() === "style") {
      styleDepth += 1;
      stylePath = path;
      styleText = "";
    }

    const animateLike = tag.name === "animate" || tag.name === "set";
    for (const [name, value] of Object.entries(tag.attributes)) {
      const lower = name.toLowerCase();
      if (lower.startsWith("on")) {
        add(path, `event-handler attribute "${name}" is not allowed`);
      }
      if (lower === "href" || lower === "xlink:href") {
        if (!isSafeHref(String(value))) {
          add(path, `"${name}" points outside the document: ${String(value)}`);
        }
      }
      if (animateLike && lower === "attributename") {
        const target = String(value).toLowerCase();
        if (target === "href" || target === "xlink:href" || target.startsWith("on")) {
          add(path, `animate/set may not target "${value}"`);
        }
      }
    }
  });

  parser.on("text", (text) => {
    if (styleDepth > 0) styleText += text;
  });

  parser.on("cdata", (text) => {
    if (styleDepth > 0) styleText += text;
  });

  parser.on("closetag", (tag) => {
    if (tag.name.toLowerCase() === "style") {
      styleDepth = Math.max(0, styleDepth - 1);
      if (styleDepth === 0) {
        const problem = unsafeCss(styleText);
        if (problem !== null) add(stylePath, problem);
        styleText = "";
      }
    }
    stack.pop();
  });

  try {
    parser.write(content).close();
  } catch (error) {
    add("/", `could not parse the SVG: ${error instanceof Error ? error.message : String(error)}`);
  }

  return issues;
}

/** Default for the `sanitize` option, from `NAKKAS_SANITIZE`. */
export function sanitizeByDefault(env: NodeJS.ProcessEnv = process.env): boolean {
  return /^(1|true|yes)$/i.test((env.NAKKAS_SANITIZE ?? "").trim());
}
