import { createRequire } from "node:module";

const _require = createRequire(import.meta.url);

/** Package version, read once at module load. */
export const VERSION = (_require("../package.json") as { version: string }).version;
