# DESIGN.md Extract Skill

Extract a DESIGN.md from any live website using the `brandmd` CLI tool.

## What is brandmd?

A CLI that renders a website in a headless browser (Playwright), extracts computed CSS styles, clusters them into design tokens, and outputs a structured DESIGN.md following the Google Stitch specification.

## Usage

```bash
# Extract from a URL and output to stdout
npx brandmd https://example.com

# Save to a file
npx brandmd https://example.com -o DESIGN.md

# Get raw tokens as JSON
npx brandmd https://example.com --json
```

## What it Extracts

| Token Type | How |
|-----------|-----|
| **Colors** | Clusters all computed colors, assigns semantic roles (primary, secondary, accent, neutral, danger, success) |
| **Typography** | Identifies font families, size scale, weight usage, line heights |
| **Spacing** | Detects spacing patterns from margins/paddings |
| **Border Radius** | Groups radius values |
| **Shadows** | Captures box-shadow definitions |
| **Components** | Identifies button styles, input styles, card patterns |

## Workflow

1. User provides a URL: "Extract the design system from https://mysite.com"
2. Run: `npx brandmd {url} -o DESIGN.md`
3. Parse the generated DESIGN.md
4. Use the tokens to generate new UI that matches the source site's aesthetic
5. If the extraction is incomplete, supplement with manual inspection

## Prerequisites

- Node.js 18+ (already available in modular9)
- Playwright (installed automatically by brandmd on first run)

## Integration with Stitch

Since DESIGN.md is a Google Stitch concept, extracted files can be:
- Fed directly into the Stitch connector for cloud-based UI generation
- Used with the design-md-apply skill for local generation
- Stored in the project root for any AI agent to read

## When to Use

- Client says "make it look like their existing website"
- Redesigning a site while keeping the same brand tokens
- Creating a component library that matches an existing product
- Competitive analysis of a brand's design system
