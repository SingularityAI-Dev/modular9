import type { ValidationResult } from "./types.js";
/**
 * Validate raw LOGIC.md file content against the JSON Schema.
 *
 * - Accepts the full file content string (with `---` delimiters)
 * - Extracts YAML frontmatter using gray-matter
 * - Validates against the JSON Schema using ajv (allErrors: true)
 * - Maps ajv error paths to YAML source line numbers
 * - Returns a discriminated union: ValidationSuccess | ValidationFailure
 */
export declare function validate(fileContent: string): ValidationResult;
//# sourceMappingURL=validator.d.ts.map