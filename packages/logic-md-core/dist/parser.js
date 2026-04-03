// =============================================================================
// LOGIC.md v1.0 - Frontmatter Parser
// =============================================================================
// Extracts YAML frontmatter and markdown body from LOGIC.md file content.
// Returns a discriminated union (ParseSuccess | ParseFailure) so callers
// can narrow safely. Schema validation belongs to Phase 4 -- this module
// only extracts and casts.
// =============================================================================
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const matter = require("gray-matter");
// -----------------------------------------------------------------------------
// Parser
// -----------------------------------------------------------------------------
/**
 * Parse a LOGIC.md file string into typed frontmatter data and markdown body.
 *
 * - Returns `ParseSuccess` when frontmatter is successfully extracted.
 * - Returns `ParseFailure` with descriptive errors for all invalid inputs.
 * - Does NOT validate against the JSON Schema (that is the validator's job).
 */
export function parse(input) {
    // Guard: empty or whitespace-only input
    if (!input || input.trim() === "") {
        return {
            ok: false,
            errors: [{ message: "Input is empty" }],
        };
    }
    // Pre-check: must have frontmatter delimiters
    if (!matter.test(input)) {
        return {
            ok: false,
            errors: [
                {
                    message: "No YAML frontmatter found. LOGIC.md files must start with `---`",
                },
            ],
        };
    }
    try {
        const result = matter(input);
        return {
            ok: true,
            data: result.data,
            content: result.content,
        };
    }
    catch (error) {
        const err = error;
        const message = err.reason ?? err.message ?? "Failed to parse YAML frontmatter";
        const line = err.mark?.line != null ? err.mark.line + 1 : undefined;
        const column = err.mark?.column;
        return {
            ok: false,
            errors: [{ message, line, column }],
        };
    }
}
//# sourceMappingURL=parser.js.map