---
spec_version: "1.0"
name: dependency-graph-resolver
description: Build and resolve a dependency graph from inputs; detect cycles.
reasoning:
  strategy: got
  max_iterations: 4
steps:
  build:
    description: Construct the adjacency list from the provided nodes and edges.
    instructions: >
      Read the `nodes` array (each node has an `id`) and `edges` array (each edge has
      `from` and `to` fields). Build an adjacency list representing the dependency graph.
      Validate that all edge endpoints reference valid node ids.
  resolve:
    description: Topologically sort the graph and detect cycles.
    needs:
      - build
    instructions: >
      Using the adjacency list from the build step, perform a depth-first topological sort.
      If a back-edge is detected, record the cycle. Produce `order` as an array of node
      ids in topological execution order (leaves first). Set `cycles_detected` to true if
      any cycle was found, false otherwise. When cycles exist, still produce the best
      partial order for acyclic subgraphs.
    verification:
      check: "output.cycles_detected === false"
      on_fail: escalate
      on_fail_message: Cycle detected in dependency graph; escalate for manual resolution.
contracts:
  inputs:
    - name: nodes
      type: array
      required: true
      description: Array of node objects, each with an `id` field.
    - name: edges
      type: array
      required: true
      description: Array of edge objects with `from` and `to` node id fields.
  outputs:
    - name: order
      type: array
      required: true
      description: Node ids in topological execution order (leaves first).
    - name: cycles_detected
      type: boolean
      required: true
      description: True if one or more cycles were found in the dependency graph.
quality_gates:
  pre_output:
    - name: cycles-detected
      check: "output.cycles_detected === false"
      severity: warning
      on_fail: escalate
      message: Dependency cycle detected; human intervention required before execution.
---

# Dependency Graph Resolver

Graph-of-Thoughts strategy agent. Builds a directed dependency graph from node/edge
inputs, performs topological sorting, and flags any cycles that would prevent safe
linear execution.
