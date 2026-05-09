# Modular9 Handover Report — 2026-04-23 (AGWA)

**Session scope:** WhatsApp connector UX overhaul — migrate from legacy Business API to unified Baileys QR-pairing architecture for both Personal and Dedicated number types.

**Repo:** `SingleSourceStudios/modular9` (local: `/Users/rainierpotgieter/development/modular9`)
**Production:** https://modular9.vercel.app
**Worker:** https://modular9-worker.onrender.com (/health)
**Latest commit on main:** `54b3aed` (fix: Baileys QR generation — override stale protocol version in rc.9)

---

## 1. What changed this session

### Commit chain (3 commits, all on `main`)

| Commit | Message |
|--------|---------|
| `9fff324` | feat: WhatsApp connector UX overhaul — Personal/Business toggle + auto QR |
| `9509c93` | fix: WhatsApp connector — both modes use Baileys QR, no Business API |
| `54b3aed` | fix: Baileys QR generation — override stale protocol version in rc.9 |

### Diffstat (cumulative)

```
src/components/canvas/nodes/advanced-settings-dialog.tsx | 155 +++++++++-----
src/lib/auth.ts                                         |   4 +-
src/lib/execution/connector-executor.ts                 | 183 +++++------------
src/lib/whatsapp/session-manager.ts                     |   3 +
4 files changed, 158 insertions(+), 187 deletions(-)
```

---

## 2. Architecture before vs. after

### Before
- WhatsApp connector had two execution paths:
  - **"Business API"** — required `access_token` + `phone_number_id`, hit Meta's Cloud API (`graph.facebook.com`), supported `send_template` action
  - **"Personal"** — used local Baileys QR session
- Users had to understand the difference, manually enter Business API credentials, and choose the right mode
- `executeWhatsApp()` in connector-executor.ts had ~180 lines of Business API fetch logic (Graph API calls, template message formatting, etc.)

### After
- **Unified Baileys-only architecture** — both "Personal" and "Dedicated" modes use the identical local QR-pairing flow
- Zero Meta Cloud API / Business API code remains
- `executeWhatsApp()` is now 35 lines — delegates everything to `session-manager.ts`
- The Personal/Dedicated toggle is **purely informational** — it only changes the helper text shown to the user, not the execution path
- `session_id` is auto-generated on dialog open (no user input needed)
- QR code renders automatically once a session ID exists

---

## 3. File-by-file breakdown

### 3.1 `src/components/canvas/nodes/advanced-settings-dialog.tsx`

**WhatsApp connector definition (lines 553-569):**
```typescript
whatsapp: {
    label: 'WhatsApp',
    color: '#25D366',
    authFields: [
      { key: 'number_type', label: 'Number Type', type: 'text', placeholder: 'dedicated' },
      { key: 'session_id', label: 'Session ID', type: 'text', placeholder: 'auto-generated' },
    ],
    actions: [
      { value: 'send_message', label: 'Send Message', params: [...] },
      { value: 'send_media', label: 'Send Media', params: [...] },
    ],
}
```

- Removed: `access_token`, `phone_number_id` auth fields
- Removed: `send_template` action
- Added: `number_type` field (rendered as toggle, not text input)
- Added: `session_id` field (hidden from UI, auto-generated)

**Number Type toggle rendering (lines 1366-1420):**
- When `pluginId === 'whatsapp' && field.key === 'number_type'`: renders two styled toggle buttons instead of a text input
- 📱 **Personal Number** — emerald styling when active, shows amber warning: "You can't message yourself on your own number. Install WhatsApp Business on your phone…"
- 📲 **Dedicated Number** — blue styling when active (default), shows green: "✓ Recommended — use a second number so you can message the agent from your personal WhatsApp"
- Both buttons auto-generate a `session_id` if one doesn't exist yet: `session-${Date.now()}`

**Session ID suppression (line 1423):**
```typescript
if (pluginId === 'whatsapp' && field.key === 'session_id') return null
```
Hides the raw session_id field — it's auto-managed, never shown to the user.

**WhatsAppQRAuth component mount (lines 1459-1462):**
```typescript
{pluginId === 'whatsapp' && connectorConfig.auth.session_id && (
  <WhatsAppQRAuth sessionId={connectorConfig.auth.session_id} />
)}
```
Renders automatically once `session_id` exists (which happens on first toggle click).

**WhatsAppQRAuth component (lines 1039-1155):**
- Polls `/api/whatsapp/session` with `action: 'status'` every 5 seconds
- "Link Device" button sends `action: 'link'` → gets QR data URL back → renders `<img>` of QR
- Shows green "Device Linked Successfully" banner when status transitions to `connected`
- "Disconnect" button sends `action: 'disconnect'` with `delete: true` to wipe credentials
- Auto-transitions from QR → Connected when user scans

### 3.2 `src/lib/execution/connector-executor.ts`

**`executeWhatsApp()` (lines 3108-3143):**
Complete rewrite — removed ~150 lines of Business API logic. Now:
1. Reads `config.auth.session_id`
2. Dynamically imports `session-manager.ts`
3. Routes to `sendMessage()` or `sendMedia()` based on `config.action`
4. Returns `ConnectorResult` shape

No Meta Graph API code, no `access_token` handling, no `send_template` action.

**Note:** The function header comment still says "Business Cloud API" (line 3105) — cosmetic, not functional.

**`testConnectorAuth()` WhatsApp case (lines 2366-2386):**
```typescript
case 'whatsapp': {
    const sessionId = auth.session_id
    if (!sessionId) return { ok: false, message: 'Session ID is required — reopen the connector dialog to auto-generate one' }
    const { getSessionStatus } = await import('../whatsapp/session-manager')
    const status = getSessionStatus(sessionId)
    const numberType = auth.number_type || 'dedicated'
    const label = numberType === 'personal' ? 'personal' : 'dedicated'
    if (status.status === 'connected') {
        return { ok: true, message: `Connected to WhatsApp (${label} number) via Baileys` }
    } else if (status.status === 'qr' || status.status === 'connecting') {
        return { ok: false, message: 'Session exists but not fully connected. Scan the QR code first.' }
    } else {
        return { ok: false, message: 'No active session. Open settings and scan the QR code to link your device.' }
    }
}
```

### 3.3 `src/lib/whatsapp/session-manager.ts` (277 lines, complete file)

Centralized Baileys session lifecycle manager. **No changes to logic this session** — only a version override was added.

| Export | Purpose |
|--------|---------|
| `startSession(sessionId)` | Creates Baileys socket, generates QR as data URL, returns `{ status, qrDataUrl, message }` |
| `getSessionStatus(sessionId)` | Returns current status: `connected`, `qr`, `connecting`, `disconnected`, `no_session` |
| `sendMessage(sessionId, to, text)` | Sends text message via active Baileys socket, normalizes phone → JID |
| `sendMedia(sessionId, to, mediaUrl, caption?)` | Sends image with caption via active Baileys socket |
| `disconnectSession(sessionId, deleteCredentials?)` | Ends socket, optionally `rmSync` credential files |
| `listSessions()` | Reads `~/.modular9/whatsapp-sessions/` directory, cross-references active sessions |

**Key implementation details:**
- Sessions persisted at `~/.modular9/whatsapp-sessions/<sessionId>/` via `useMultiFileAuthState`
- In-memory `activeSessions` Map tracks live sockets + QR state
- Auto-reconnect on non-logout disconnects (line 112)
- 60-second timeout on initial QR generation (line 138)
- **Critical fix (line 65):** `version: [2, 3000, 1034074495]` overrides hardcoded stale protocol version in `@whiskeysockets/baileys@7.0.0-rc.9` that causes `405 Connection Failure` errors
- Browser fingerprint: `['Chrome', 'macOS', '14.4.1']` (line 66)

### 3.4 `src/app/api/whatsapp/session/route.ts` (66 lines, unchanged)

POST endpoint with 5 actions:

| Action | Params | Returns |
|--------|--------|---------|
| `link` | `sessionId` | QR data URL or connected status |
| `status` | `sessionId` | Current session status |
| `send` | `sessionId, to, text` | Send result |
| `disconnect` | `sessionId, delete` | Disconnect confirmation |
| `list` | — | All stored sessions |

### 3.5 `src/lib/auth.ts` (minor)

Added `allowDangerousEmailAccountLinking: true` to resolve `OAuthAccountNotLinked` errors when same email is used across GitHub and Google OAuth providers.

---

## 4. Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@whiskeysockets/baileys` | `7.0.0-rc.9` | WhatsApp Web multi-device protocol (Baileys) |
| `qrcode` | `^1.5.4` | QR code to data URL generation |
| `@types/qrcode` | `^1.5.6` | TypeScript types for qrcode |

All three were already in `package.json` before this session. No new dependencies added.

---

## 5. What was removed

- **Business API auth fields**: `access_token` (Meta Graph API token), `phone_number_id` (WABA phone number ID)
- **`send_template` action**: Used to send pre-approved WhatsApp Business template messages via Meta's API
- **~150 lines of Meta Graph API fetch logic** in `executeWhatsApp()`: template message formatting, media upload via `graph.facebook.com`, Business API error handling
- **Dual-path execution model**: No more branching between "is this a Business API config or a Personal QR config?"

---

## 6. What was NOT changed (and why)

- **Session manager core logic** — already working from previous session. Only the version override was added.
- **API route** — already correct, no changes needed.
- **Worker integration** — `connector-executor.ts` is imported by the worker unchanged; the dynamic import of `session-manager.ts` works in both Next.js and worker contexts.
- **Database schema** — WhatsApp connector config is stored as JSON in the node's `data` field; no migration needed.

---

## 7. Known issues & non-blockers

### 7.1 Cosmetic: Stale comment in connector-executor.ts
Line 3105 still reads `// WhatsApp (Business Cloud API)` — should say `// WhatsApp (Baileys QR)`. Cosmetic only.

### 7.2 Hydration mismatches
Browser extensions occasionally inject DOM nodes causing React hydration warnings in console. No functional impact.

### 7.3 Knowledge-base Zod validation errors
Legacy `knowledge-base` plugin schema validation errors appear in worker logs. Unrelated to WhatsApp work — pre-existing from Phase 25.

### 7.4 Google OAuth
`AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` env vars need populating for production Google sign-in. Unrelated to this session's scope.

---

## 8. Verification checklist (not yet performed)

- [ ] Open WhatsApp connector node on canvas → confirm Number Type toggle renders with Personal/Dedicated buttons
- [ ] Confirm session_id field is NOT visible as raw text input
- [ ] Click "Link Device" → confirm QR code appears within 10 seconds
- [ ] Scan QR with WhatsApp → Linked Devices → confirm green "Device Linked Successfully" banner
- [ ] Run workflow with `send_message` action → confirm message delivered via Baileys socket
- [ ] Run workflow with `send_media` action → confirm image delivered
- [ ] Click "Disconnect" → confirm session cleared
- [ ] Toggle between Personal and Dedicated → confirm helper text changes, QR component remains
- [ ] Check worker logs (`pnpm worker:dev`) for Baileys socket stability over idle period

---

## 9. Environment status at session end

| Component | Status | Duration |
|-----------|--------|----------|
| `pnpm dev` (Next.js) | Running | ~4h20m on `localhost:3000` |
| `pnpm worker:dev` | Running | ~5h10m |
| Git branch | `main` | Clean (only untracked: `docs/handovers/`) |

---

## 10. Key design decisions locked this session

1. **Personal and Dedicated modes are identical under the hood.** Both use Baileys QR pairing. The toggle only changes the advisory text shown to the user. This was a deliberate simplification — there's no technical difference between linking your personal number vs. a dedicated SIM.

2. **Session ID is auto-generated, never user-facing.** Format: `session-${Date.now()}`. This prevents session collision issues and removes a confusing text input from the UX.

3. **No Business API support retained.** The Meta Cloud API path was fully removed, not gated behind a flag. Rationale: Business API requires a Facebook Business Manager account, app review, and ongoing token management — complexity that doesn't match the self-hosted, personal-use nature of Modular9 workflows.

4. **Baileys version pinned at `7.0.0-rc.9` with protocol version override.** The `version: [2, 3000, 1034074495]` override is required because rc.9 ships with a stale hardcoded protocol version that WhatsApp servers reject with `405 Connection Failure`. This is a known issue in the Baileys community.

---

## 11. For the next session — start here

1. **Run the verification checklist** (section 8). This is the single most important thing — the code changes are complete but untested end-to-end.
2. **If QR doesn't appear:** Check worker logs for Baileys connection errors. Likely cause: protocol version mismatch (section 3.3, line 65). Try updating the version array to match the latest WhatsApp Web version.
3. **If QR appears but scanning fails:** Check that the Baileys socket isn't being garbage-collected. The `activeSessions` Map holds references, but server-side Next.js may aggressively reclaim memory. If this happens, the session manager may need to move to the worker process.
4. **If everything works:** This feature is done. Move on to the next priority from the previous handover (filter handoff bug, section 3.1 of `modular9-handover-2026-04-21.md`).

---

## 12. Gotchas learned this session

- **Baileys `7.0.0-rc.9` ships with a stale protocol version** that causes `405 Connection Failure`. Must override `version` in `makeWASocket()` options. This will likely need updating again when WhatsApp bumps their protocol.
- **`useMultiFileAuthState` requires a writable directory** — on production, ensure the worker process has write access to `~/.modular9/whatsapp-sessions/`.
- **WhatsApp QR codes expire after ~20 seconds.** The session manager handles this by emitting new QR codes on the `connection.update` event, but the frontend polls every 5 seconds — there can be a stale QR displayed for up to 5 seconds after expiry.
- **`allowDangerousEmailAccountLinking: true`** in Auth.js resolves `OAuthAccountNotLinked` when users sign in with the same email via different providers (GitHub + Google). This is a security tradeoff — acceptable for a self-hosted tool, not for a multi-tenant SaaS.
