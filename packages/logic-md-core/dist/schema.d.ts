import { type ValidateFunction } from "ajv";
import type { LogicSpec } from "./types.js";
/**
 * Reads and parses the embedded JSON Schema from disk.
 * Uses `import.meta.url` for path resolution so it works regardless
 * of the caller's working directory.
 */
export declare function getSchema(): Record<string, unknown>;
/**
 * Creates (or returns cached) ajv ValidateFunction for LogicSpec.
 *
 * Configuration:
 * - `allErrors: true` -- reports every validation error, not just the first
 * - `strict: true` -- enforces strict schema authoring
 * - `ajv-formats` -- enables format keywords like "uri"
 *
 * The validator is compiled once and cached for the lifetime of the module.
 */
export declare function createValidator(): ValidateFunction<LogicSpec>;
//# sourceMappingURL=schema.d.ts.map