/**
 * Connector Executor — direct API calls for native integration nodes.
 *
 * Each connector bypasses the LLM entirely and calls the target service's
 * REST API (or CLI) using credentials stored in node.data.connectorConfig.
 * Upstream node output is injected as the body/content/description field
 * automatically so LLM-generated content flows into the action.
 *
 * This file is the dispatcher and the public surface. The connector bodies live
 * in `./connectors/*`, one module per domain, dispatched through
 * CONNECTOR_REGISTRY. It was a single 5,038-line file until 2026-08-01; the
 * split moved code verbatim, so behaviour is unchanged.
 *
 * Import from here, not from the individual modules: the re-exports below are
 * the stable surface (`CONNECTOR_PLUGIN_IDS`, `executeConnector`,
 * `testConnectorAuth`, `mergedSignal`, and the config/result types).
 *
 * SERVER-SIDE ONLY. These run with host privileges; any new CLI-spawning
 * connector must use argv execFile and validate its params before the spawn.
 */

import type { ConnectorConfig, ConnectorResult } from "./connectors/types"
import { CONNECTOR_REGISTRY } from "./connectors/registry"

export {
  CONNECTOR_PLUGIN_IDS,
  type ConnectorPluginId,
  type ConnectorConfig,
  type ConnectorResult,
  type ConnectorExecutor,
} from "./connectors/types"
export { mergedSignal, type MergedSignal } from "./connectors/http"
export { testConnectorAuth } from "./connectors/auth-test"

/** Per-call deadline applied to every connector that accepts one. */
const CONNECTOR_TIMEOUT_MS = 30_000

/**
 * Runs one connector node.
 *
 * Never throws for an unknown plugin id: an unregistered connector returns a
 * failed ConnectorResult, which the DAG engine records and attributes like any
 * other connector failure.
 */
export async function executeConnector(
  pluginId: string,
  config: ConnectorConfig,
  upstreamContent: string,
  signal?: AbortSignal
): Promise<ConnectorResult> {
  const executor = CONNECTOR_REGISTRY[pluginId as keyof typeof CONNECTOR_REGISTRY]
  if (!executor) {
    return { success: false, data: null, raw: `Unknown connector: ${pluginId}` }
  }
  return executor(config, upstreamContent, signal, CONNECTOR_TIMEOUT_MS)
}
