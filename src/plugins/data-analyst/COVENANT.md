---
covenant_version: "1.0"
name: data-analyst
version: 1.0.0
stability: stable
domain:
  purpose: "Profile data, write queries, and produce visualizations from tabular sources"
  depth: shallow
interface:
  entry_point: ./plugin.json
  surface:
    - name: query-writing
      description: "Generate a SQL query string from a natural-language request"
      accepts: [request]
      returns: [query]
contracts:
  inputs:
    request:
      type: string
      required: true
      description: "Natural-language description of the desired query"
  outputs:
    query:
      type: string
      description: "The generated SQL query string"
quality:
  fixtures:
    - id: minimal
      name: minimal happy path
      operation: query-writing
      input: { request: "count all rows" }
      expect: { query: "" }
---

# Data Analyst

Public design contract for the `data-analyst` plugin. The `minimal` fixture
exercises the `query-writing` operation against the deterministic simulator
headlessly in CI. Its `expect` records the simulator's default output
(string→"") as the contract's intent; note the upstream runner does not yet
compare `expect` (see `docs/adr/0001-covenant-md-adoption.md`).
