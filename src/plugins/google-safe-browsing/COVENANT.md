---
covenant_version: "1.0"
name: google-safe-browsing
version: "1.0.0"
stability: stable
domain:
  purpose: "Check URLs against Google's Safe Browsing threat lists for malware, phishing, and unwanted software"
  depth: deep
---

# Google Safe Browsing

This covenant is the public design contract for the `google-safe-browsing` plugin.
It was scaffolded from `plugin.json` and carries the minimal valid surface.
Enrich it with `interface.surface`, `contracts`, and `quality.fixtures` as
the plugin's boundary stabilises (see `docs/covenant.md`).
