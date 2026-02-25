# Phase 1: Foundation - Context

**Gathered:** 2026-02-25
**Status:** Ready for planning

<domain>
## Phase Boundary

Auth, encrypted BYOK credential storage, data layer, and project scaffold. Users can register, log in, securely store API keys for LLM providers, and the platform runs locally via Docker Compose. No canvas, no execution — just the foundations everything else builds on.

</domain>

<decisions>
## Implementation Decisions

### Authentication

- **Providers:** Email/password + Google OAuth + GitHub OAuth
- **Email verification:** Required — user must verify email before accessing the platform
- **Error messaging:** Generic messages only — "Email or password is incorrect" (never reveal which field is wrong)
- **Auth screens:** Branded — Vulpin Modular wordmark/logo, dark-themed background, sets the visual tone from the very first interaction

### BYOK Settings Panel

- **Key display after save:** Masked with last 4 characters visible (e.g., `sk-...abc1`) — confirms saved, identifies which key, never exposes it
- **Key validation:** "Test connection" button per provider — makes a minimal API call to confirm the key works before the user relies on it in a workflow
- **Settings access:** Gear icon in the top-right corner of the platform shell
- **Settings layout:** Full settings page (route: `/settings`) — not a modal or drawer; provides room for 6+ providers

### Post-Login / First-Run Experience

- **Landing route:** `/canvas` or `/workspace` — user lands directly on the main working area, not a dashboard
- **First visit:** Empty canvas with a subtle "Start by adding your first node" hint — gets straight to the product
- **BYOK nudge:** Soft — non-intrusive banner prompts "Add API keys in Settings to run workflows" if no keys are configured; user can explore freely before setting up
- **Onboarding:** Claude's discretion — minimal, unobtrusive approach (e.g., a few first-visit tooltips that disappear after interaction)

### Platform Shell & Navigation

- **Structure:** Left sidebar + top bar — standard SaaS layout
  - Left sidebar: Plugin library, Workflows, Settings links (placeholder sections; content fills in Phase 2)
  - Top bar: Logo/wordmark (left), user avatar + gear icon (right); workflow controls come in Phase 2
- **Phase 1 sidebar:** Placeholder structure — sidebar shell with labelled sections already in place, content fills in Phase 2
- **Theme:** Dark by default — dark background, light text; developer aesthetic consistent with the tool's target audience and visual identity
- **Top bar Phase 1:** Minimal — logo left, user avatar + settings gear right; no workflow controls yet

### Claude's Discretion

- Exact onboarding tooltip copy and animation style
- Precise spacing, typography scale, and component radius values
- Loading skeleton / spinner design
- Error state handling on OAuth failures
- Exact colour palette beyond "dark" — Claude picks specific hex values consistent with a modern SaaS aesthetic

</decisions>

<specifics>
## Specific Ideas

- "Clean, sleek, modern, simple to use but extremely powerful" — the visual language should feel like Vercel or Linear, not n8n. Precision, not noise.
- Dark theme is the primary / only theme for MVP — no light mode toggle needed until users ask
- The auth screen is the first impression — it should have presence, not look like a generic form

</specifics>

<deferred>
## Deferred Ideas

- Light mode / theme toggle — Phase 1 ships dark only; toggle is a post-MVP preference feature
- Profile page (display name, avatar, billing) — not in Phase 1 scope; settings is API keys only
- Team/org accounts, invite links — individual accounts only for MVP

</deferred>

---

*Phase: 01-foundation*
*Context gathered: 2026-02-25*
