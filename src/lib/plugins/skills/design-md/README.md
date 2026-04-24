# Design-MD Skills — Attribution

## Content Source

The DESIGN.md content in `generated.ts` is sourced from the **`getdesign`** npm package:

- **Actual content publisher:** [`getdesign`](https://www.npmjs.com/package/getdesign) npm package v0.6.8
- **Curated index / upstream repo:** https://github.com/VoltAgent/awesome-design-md (MIT)
- **Last fetched:** 2026-04-24T18:19:07.929Z (getdesign@0.6.8)
- **Per-site content:** © respective site owners (Stripe, Linear, Figma, Apple, IBM, etc.)
- **Compilation:** © VoltAgent 2026, redistributed under MIT

### Why Dual Attribution

The project context (CONTEXT.md DSP-D4) originally cited
`raw.githubusercontent.com/VoltAgent/awesome-design-md/...` as the upstream URL.
Research discovered that the GitHub repo only contains 113-byte stub `README.md` files
that redirect users to the `getdesign` npm package. The actual DESIGN.md content ships
exclusively via the `getdesign` npm package on jsDelivr CDN:

```
https://cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/<site>.md
```

Both parties are credited: VoltAgent curates the awesome-design-md index, and the
`getdesign` package (published separately) provides the rendered content.

## License

MIT License

Copyright (c) 2026 VoltAgent

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Refresh Procedure

To update the vendored content when upstream releases a new package version:

1. Bump `GETDESIGN_VERSION` in `scripts/fetch-design-md.ts` to the new version
2. Run `pnpm skills:refresh`
3. Commit the updated `generated.ts`

The script is idempotent — re-running it overwrites `generated.ts` with fresh content.

## Edit Policy

Fetched content in `generated.ts` is left unmodified except for CRLF→LF line-ending
normalisation (DSP-D15). Do **not** hand-edit `generated.ts` — re-run the script
instead to ensure consistency with the upstream source.

## Sites Included

31 design systems:
`claude`, `cohere`, `minimax`, `mistral.ai`, `ollama`, `opencode.ai`, `replicate`,
`runwayml`, `together.ai`, `voltagent`, `x.ai`, `cursor`, `expo`, `linear.app`,
`lovable`, `mintlify`, `sentry`, `supabase`, `vercel`, `zapier`, `clickhouse`,
`composio`, `hashicorp`, `sanity`, `stripe`, `figma`, `notion`, `apple`, `ibm`,
`nvidia`, `uber`.

TypeScript object keys use kebab-slug form (dots replaced with hyphens):
`mistral-ai`, `linear-app`, `x-ai`, `opencode-ai`, `together-ai`, etc.
