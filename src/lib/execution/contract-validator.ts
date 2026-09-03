/**
 * Output contract validator for Modular9 agent execution.
 *
 * Validates LLM response text against the declared `contracts.outputs` schema
 * from a LogicSpec (@logic-md/core). Implements MW-05: post-call output
 * contract validation.
 *
 * Key design decisions:
 * - Uses ajv (already a transitive dependency via @logic-md/core) for JSON Schema validation
 * - Validation is pure synchronous schema comparison — no LLM call — completing in < 50ms
 * - No contract in the merged spec → always returns valid (SDK-03 backward compat)
 * - Malformed JSON in the LLM response is treated as a validation failure
 *
 * SERVER-SIDE ONLY — runs inside the BullMQ worker / inline executor.
 */

import Ajv from 'ajv'
import type { ContractField, LogicSpec } from '@logic-md/core'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Result of validating LLM output against a declared contract schema.
 */
export interface ContractValidationResult {
  valid: boolean
  errors: Array<{ field: string; message: string }>
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Converts an array of ContractField definitions from @logic-md/core into a
 * JSON Schema object suitable for ajv validation.
 *
 * Exported because the SAME schema must reach the model as an instruction
 * (LogicMiddleware.compile stamps it onto the step's output_schema, which
 * @logic-md/core renders into the system prompt) and the validator below. When
 * these two drifted apart, the model was judged against a schema it was never
 * shown — see the header note on fenced output for the other half of that bug.
 *
 * Each ContractField maps to a JSON Schema property:
 * - `field.name`        → property key
 * - `field.type`        → JSON Schema `type`
 * - `field.required`    → adds to `required` array (when === true)
 * - `field.constraints` → spread as additional schema keywords (minLength, etc.)
 * - `field.properties`  → passed through as-is (nested object schema)
 * - `field.items`       → passed through as-is (array item schema)
 */
export function buildJsonSchemaFromContractFields(
  fields: ContractField[]
): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  const required: string[] = []

  for (const field of fields) {
    const fieldSchema: Record<string, unknown> = {
      type: field.type,
    }

    if (field.description) {
      fieldSchema.description = field.description
    }

    if (field.constraints) {
      Object.assign(fieldSchema, field.constraints)
    }

    if (field.properties) {
      fieldSchema.properties = field.properties
    }

    if (field.items) {
      fieldSchema.items = field.items
    }

    properties[field.name] = fieldSchema

    // Only add to required array when required is explicitly true
    // (required can also be an array of sub-property names for object fields)
    if (field.required === true) {
      required.push(field.name)
    }
  }

  const schema: Record<string, unknown> = {
    type: 'object',
    properties,
  }

  if (required.length > 0) {
    schema.required = required
  }

  return schema
}

/**
 * Removes a single leading ```json (or bare ```) fence and its closing fence.
 * Deliberately narrow: it only unwraps a fence that encloses the whole
 * response, so prose containing a code block still fails validation as it
 * should.
 */
function stripCodeFence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed
    .replace(/^```(?:json)?[ \t]*\r?\n?/i, '')
    .replace(/\r?\n?```$/, '')
    .trim()
}

// ---------------------------------------------------------------------------
// Main validation function
// ---------------------------------------------------------------------------

/**
 * Validates LLM output text against the declared `contracts.outputs` schema
 * in a LogicSpec.
 *
 * Returns:
 * - `{ valid: true, errors: [] }` when no output contract is declared (no-op path)
 * - `{ valid: false, errors: [{ field: "_root", message: "Output is not valid JSON" }] }`
 *   when the output cannot be parsed as JSON
 * - ajv validation result when a contract is declared and the output is valid JSON
 *
 * Performance: < 50ms — pure synchronous ajv schema comparison, no LLM call.
 *
 * @param output - Raw LLM response text
 * @param spec   - Merged LogicSpec with optional contracts.outputs declaration
 */
export function validateOutputContract(
  output: string,
  spec: LogicSpec
): ContractValidationResult {
  // No contract declared — always valid (SDK-03 backward compat)
  if (!spec.contracts?.outputs || spec.contracts.outputs.length === 0) {
    return { valid: true, errors: [] }
  }

  // Attempt to parse LLM output as JSON. Models routinely wrap a correct JSON
  // answer in a ```json fence even when told to emit raw JSON, and a bare
  // JSON.parse rejects that as "Output is not valid JSON" — failing the node on
  // formatting rather than content. Strip one fence before parsing.
  let parsed: unknown
  try {
    parsed = JSON.parse(stripCodeFence(output))
  } catch {
    return {
      valid: false,
      errors: [{ field: '_root', message: 'Output is not valid JSON' }],
    }
  }

  // Build JSON Schema from contract field definitions
  const schema = buildJsonSchemaFromContractFields(spec.contracts.outputs)

  // Validate against schema using ajv
  // allErrors: true  — collect all errors, not just the first
  // strict: false    — don't fail on unknown keywords (e.g. custom constraints)
  const ajv = new Ajv({ allErrors: true, strict: false })
  const validate = ajv.compile(schema)
  const isValid = validate(parsed)

  if (isValid) {
    return { valid: true, errors: [] }
  }

  // Map ajv errors to our simplified error format
  const errors = (validate.errors ?? []).map((err) => ({
    field: err.instancePath || '_root',
    message: err.message || 'Validation failed',
  }))

  return { valid: false, errors }
}
