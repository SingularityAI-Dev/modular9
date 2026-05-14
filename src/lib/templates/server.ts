import 'server-only'

import { WORKFLOW_TEMPLATES, type WorkflowTemplate } from '@/lib/templates'
import { isKnowledgeBaseEnabled } from '@/lib/feature-flags'

/**
 * Server-only template getter (Phase 29 plan 29-05, RESEARCH Pitfall 5).
 *
 * Returns the full WORKFLOW_TEMPLATES list when ENABLE_KNOWLEDGE_BASE=true.
 * Filters out templates whose pluginIds include 'knowledge-base' when OFF.
 *
 * Lives in server.ts (not index.ts) so the client `template-list.tsx` can
 * import WORKFLOW_TEMPLATES without dragging `server-only` into the browser
 * bundle. The KB templates are still in the static array (for type safety
 * and the canvas authoring path), but never reach the API surface when the
 * flag is OFF.
 *
 * Consumers (all server):
 *   - src/app/api/templates/route.ts (template discovery list)
 *   - src/app/api/workflows/route.ts (template-load on workflow create)
 */
export function getEnabledTemplates(): WorkflowTemplate[] {
  if (isKnowledgeBaseEnabled()) return WORKFLOW_TEMPLATES
  return WORKFLOW_TEMPLATES.filter((t) => !t.pluginIds.includes('knowledge-base'))
}
