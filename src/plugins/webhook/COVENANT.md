---
covenant_version: "1.0"
name: webhook
version: "1.0.0"
stability: stable
domain:
  purpose: "Send workflow output to any HTTP endpoint via webhook"
  depth: deep
---

# Webhook

This covenant is the public design contract for the `webhook` plugin.
It was scaffolded from `plugin.json` and carries the minimal valid surface.
Enrich it with `interface.surface`, `contracts`, and `quality.fixtures` as
the plugin's boundary stabilises (see `docs/covenant.md`).
