/**
 * Single source of truth for Knowledge Base default values.
 *
 * Mirror of the default-model.ts SSOT pattern (see ./CLAUDE.md): no hardcoded
 * defaults sprinkled across components / panels / worker. If a default needs
 * to change, change it HERE only.
 *
 * - DEFAULT_KB_TOP_K: number of chunks returned per retrieval call
 * - DEFAULT_KB_SIMILARITY_THRESHOLD: cosine similarity floor (0..1)
 */
export const DEFAULT_KB_TOP_K = 5
export const DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7
