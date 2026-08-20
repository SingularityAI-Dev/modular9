/**
 * Credential smoke tests behind the "Test connection" button.
 *
 * Thin dispatcher over AUTH_TEST_REGISTRY (auth-test-registry.ts), which is
 * exhaustive over ConnectorPluginId by type. Separate from execution on
 * purpose: this path only probes auth and must return normalised messages,
 * never raw upstream error text.
 */

import { AUTH_TEST_REGISTRY, type ConnectorAuthTester } from "./auth-test-registry"
import { getErrorMessage } from "@/lib/error-message"

export async function testConnectorAuth(
  pluginId: string,
  auth: Record<string, string>
): Promise<{ ok: boolean; message: string }> {
  const tester: ConnectorAuthTester | undefined =
    AUTH_TEST_REGISTRY[pluginId as keyof typeof AUTH_TEST_REGISTRY]
  if (!tester) {
    // Only reachable for a pluginId outside the connector SSOT — the registry
    // itself cannot have gaps (exhaustive Record, enforced at compile time).
    return { ok: false, message: `Unknown connector: ${pluginId}` }
  }
  try {
    return await tester(auth)
  } catch (err) {
    return { ok: false, message: getErrorMessage(err) || "Connection test failed" }
  }
}
