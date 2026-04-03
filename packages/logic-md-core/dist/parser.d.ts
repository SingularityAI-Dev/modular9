import type { LogicSpec } from "./types.js";
/** Structured error with optional source location */
export interface ParseError {
    message: string;
    line?: number;
    column?: number;
}
/** Successful parse -- typed data + markdown body */
export interface ParseSuccess {
    ok: true;
    data: LogicSpec;
    content: string;
}
/** Failed parse -- one or more errors */
export interface ParseFailure {
    ok: false;
    errors: ParseError[];
}
/** Discriminated union returned by parse() */
export type ParseResult = ParseSuccess | ParseFailure;
/**
 * Parse a LOGIC.md file string into typed frontmatter data and markdown body.
 *
 * - Returns `ParseSuccess` when frontmatter is successfully extracted.
 * - Returns `ParseFailure` with descriptive errors for all invalid inputs.
 * - Does NOT validate against the JSON Schema (that is the validator's job).
 */
export declare function parse(input: string): ParseResult;
//# sourceMappingURL=parser.d.ts.map