# Vulpin Modular — Development Plan

## Vision

A modular, visual scripting SaaS platform built on a plugin-and-skill card architecture. Users wire together skill cards in a drag-and-drop flow to create AI-powered workflows — no deep coding required. The platform targets technically savvy users (advanced no-code developers, "vibe coders") who find existing tools like N8N and OpenClaw either too complex or too rigid.

---

## Core Architecture

### Skill Cards (Nodes)
- Each card is a self-contained plugin/skill that connects to tools via structured JSON
- Cards are interchangeable — swap one skill for another without rebuilding the workflow
- Skill library pulls from multiple sources: Anthropic, GitHub, and custom repositories
- Workflows are kept simple: 5–8 cards per flow for usability

### JSON Communication Layer
- Rigid, well-defined JSON structures for all data passing between cards
- Support for diverse data types including binary64 for images
- Fallback wrappers to handle optional content gracefully
- Image URLs passed instead of raw binary data to reduce latency and bandwidth

### AI Look-Ahead Node
- A smart intermediary card that inspects downstream requirements
- Filters and summarizes only the relevant data for the next card in the sequence
- Reduces token usage and keeps payloads lean
- Trained via reference tables that map plugin sequences to their data expectations

### Persistent State (Supabase)
- User edits and live versions stored separately for stability
- Prevents code jumbling when users modify workflows
- Enables versioning and safe rollback

---

## Visual Builder UX

- Drag-and-drop card placement and reordering
- Clean separation of code, logic, and data layers
- Logic blocks are visually highlighted for easy identification
- Skill swapping via a searchable skill library — no code editing required
- Inspired by visual scripting tools (e.g., Google Opal) but focused on AI workflow composition

---

## Security & Isolation

- Isolated execution accounts, separated from sensitive credentials
- Strict input/output rules — execution restricted to authorized channels only
- Prevents unintended side effects (unwanted posts, code injection, data leaks)
- Authentication and authorization framework for third-party integrations (Notion, Google, etc.)
- MVP may use dev-mode credentials; production will require proper OAuth flows

---

## Target Market

- ~36 million technically savvy users comfortable with basic coding and no-code tools
- Positioned between developer-heavy tools (N8N) and consumer-facing builders (OpenClaw)
- Differentiator: ease of editing, modularity, and clean logic separation
- Users can swap in specialized skill cards (e.g., motor finance, content writing) without rebuilding workflows

---

## MVP Milestones

### Week 1 — Foundation
- [ ] Set up project scaffolding and dev environment
- [ ] Define rigid JSON schema for card-to-card communication
- [ ] Implement base skill card component with input/output ports
- [ ] Build initial visual canvas with drag-and-drop card placement
- [ ] Integrate Supabase for persistent state storage
- [ ] Create 2–3 basic skill cards as proof of concept

### Week 2 — Integration & Deploy
- [ ] Implement card wiring and execution sequencing
- [ ] Build AI look-ahead node (basic data filtering between cards)
- [ ] Add skill library UI for browsing and swapping cards
- [ ] Implement image URL externalization in JSON payloads
- [ ] Create demo template workflow (5–6 cards) showcasing core capability
- [ ] Deploy MVP for early testing and feedback

---

## Post-MVP Roadmap

- Reference training tables for optimized plugin sequencing
- Visual editing tools for card/plugin customization
- Full third-party auth framework (OAuth for Notion, Google, etc.)
- Advanced card types and community skill marketplace
- Workflow templates and sharing
