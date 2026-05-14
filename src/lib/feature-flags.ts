import 'server-only'

/**
 * Knowledge Base feature flag (Phase 29 — KB-LAUNCH-06, D-16, D-19).
 *
 * Returns true ONLY when ENABLE_KNOWLEDGE_BASE is exactly the string 'true'.
 * Default (unset, '0', 'false', '1', 'TRUE', anything else) returns false.
 *
 * SERVER-ONLY. The `server-only` import enforces a build-time error if this
 * module is imported by a 'use client' component — preventing the
 * NEXT_PUBLIC_* build-time inlining trap (D-19).
 *
 * Consumers (locked across Phase 29):
 *   - src/workers/execution.worker.ts (KB branch guard)
 *   - src/lib/execution/inline-executor.ts (KB branch guard)
 *   - src/app/api/knowledge-bases/** route handlers (404 gate)
 *   - src/app/(platform)/settings/knowledge-bases/**/page.tsx (notFound() gate)
 *   - src/app/api/plugins/route.ts + src/actions/agent.ts + src/actions/demo-agent.ts (plugin registry filter)
 *   - src/lib/templates/index.ts (getEnabledTemplates() filter)
 *   - packages/modular9-mcp/src/tools/list-knowledge-bases.ts + get-knowledge-base.ts (defensive gate)
 */
export function isKnowledgeBaseEnabled(): boolean {
  return process.env.ENABLE_KNOWLEDGE_BASE === 'true'
}
