# DESIGN.md Apply Skill

Apply a curated DESIGN.md from the awesome-design-md library (69+ brands) to generate pixel-perfect UI.

## Available Brands

### AI & LLM Platforms
claude, cohere, elevenlabs, minimax, mistral.ai, ollama, opencode.ai, replicate, runwayml, together.ai, voltagent, x.ai

### Developer Tools & IDEs
cursor, expo, lovable, raycast, superhuman, vercel, warp

### Backend, Database & DevOps
clickhouse, composio, hashicorp, mongodb, posthog, sanity, sentry, supabase

### Productivity & SaaS
cal, intercom, linear.app, mintlify, notion, resend, zapier

### Design & Creative Tools
airtable, clay, figma, framer, miro, webflow

### Fintech & Crypto
binance, coinbase, kraken, mastercard, revolut, stripe, wise

### E-commerce & Retail
airbnb, meta, nike, shopify, starbucks

### Media & Consumer Tech
apple, ibm, nvidia, pinterest, playstation, spacex, spotify, uber, vodafone, wired

### Automotive
bmw, bugatti, ferrari, lamborghini, renault, tesla

## How to Use

1. User specifies a brand: "Build me a dashboard that looks like Linear"
2. Fetch DESIGN.md: `https://getdesign.md/{brand-slug}/design-md`
3. Parse the 9 sections: Visual Theme, Color Palette, Typography, Components, Layout, Depth, Do's/Don'ts, Responsive, Agent Prompt Guide
4. Generate UI code using ONLY the tokens defined in the DESIGN.md
5. Every CSS value (color, font-size, spacing, shadow) must trace to the spec

## DESIGN.md Sections

| # | Section | What to extract |
|---|---------|----------------|
| 1 | Visual Theme & Atmosphere | Mood, density, design philosophy |
| 2 | Color Palette & Roles | Semantic hex values + functional roles |
| 3 | Typography Rules | Font families, full hierarchy table |
| 4 | Component Stylings | Buttons, cards, inputs, navigation with states |
| 5 | Layout Principles | Spacing scale, grid, whitespace philosophy |
| 6 | Depth & Elevation | Shadow system, surface hierarchy |
| 7 | Do's and Don'ts | Design guardrails — MUST follow |
| 8 | Responsive Behavior | Breakpoints, touch targets, collapsing strategy |
| 9 | Agent Prompt Guide | Quick color reference, ready-to-use prompts |

## Output Format

```html
<!-- DESIGN.md: {brand} -->
<!-- Section 2: Color Palette -->
<style>
  :root {
    --primary: #...;    /* from DESIGN.md Color Palette */
    --bg: #...;         /* from DESIGN.md Color Palette */
    /* ... all tokens mapped */
  }
</style>
```

Every value must include a comment citing which DESIGN.md section it came from.
