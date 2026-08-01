/**
 * What a node does to the run when it fails.
 *
 * "halt" is the default for every node type: the run stops and the node is
 * attributed via executionHistory.failedNodeId, so a failure is visible rather
 * than inferred from strange-looking output.
 *
 * "continue" is opt-in per node. On a knowledge-base node it means downstream
 * specialists run WITHOUT the retrieved context they were designed around,
 * producing ungrounded output that still reports success. Choose it only when
 * the retrieval is genuinely an enrichment the rest of the graph can do without.
 *
 * Deliberately its own dependency-free module rather than living beside the
 * retriever: the canvas settings dialog is a client component, and importing
 * this constant from `@/lib/knowledge-base/retriever` drags the postgres driver
 * into the browser bundle (`Module not found: Can't resolve 'fs'`).
 */
export type NodeFailurePolicy = "halt" | "continue"

export const DEFAULT_NODE_FAILURE_POLICY: NodeFailurePolicy = "halt"
