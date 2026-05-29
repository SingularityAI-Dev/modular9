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
asserts the simulator's deterministic default output (string→"") so the
contract is exercised headlessly in CI.
