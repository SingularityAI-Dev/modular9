---
covenant_version: "1.0"
name: knowledge-base
version: "1.0.0"
stability: stable
domain:
  purpose: "Ingest documents and inject relevant context into downstream nodes via pgvector RAG"
  depth: deep
---

# Knowledge Base

This covenant is the public design contract for the `knowledge-base` plugin.
It was scaffolded from `plugin.json` and carries the minimal valid surface.
Enrich it with `interface.surface`, `contracts`, and `quality.fixtures` as
the plugin's boundary stabilises (see `docs/covenant.md`).
