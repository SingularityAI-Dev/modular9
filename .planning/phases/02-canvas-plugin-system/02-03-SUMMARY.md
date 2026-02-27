---
phase: 02-canvas-plugin-system
plan: 03
subsystem: workflow-persistence
tags: [drizzle, server-actions, crud, workflows, auth]
dependency_graph:
  requires: [01-02-db-schema, 01-03-auth]
  provides: [workflow-crud-actions]
  affects: [02-05-toolbar-save, 02-06-workflow-list]
tech_stack:
  added: []
  patterns:
    - Auth-gated server actions with auth() session check
    - Drizzle ORM ownership-scoped queries using AND(id, userId)
    - JSONB canvas passed directly to Drizzle (no JSON.stringify)
    - .returning({ id }) pattern for INSERT to get generated UUID
key_files:
  created:
    - src/actions/workflows.ts
  modified: []
decisions:
  - "canvas JSONB passed directly to Drizzle insert/update without JSON.stringify — matches RESEARCH.md anti-pattern warning"
  - "All queries scope by userId AND id to prevent cross-user data access at DB layer"
  - "getUserWorkflows throws Unauthorized on missing session (matches credentials action pattern)"
metrics:
  duration: 3 minutes
  completed: 2026-02-27
  tasks_completed: 1
  files_created: 1
  files_modified: 0
---

# Phase 2 Plan 3: Workflow Persistence Server Actions Summary

**One-liner:** Six auth-gated Drizzle server actions for workflow CRUD — save (create+update), load, list, duplicate, delete, rename — scoped by userId for cross-user isolation.

## What Was Built

### Server Actions in `src/actions/workflows.ts`

| Function | Signature | DB Operation |
|----------|-----------|--------------|
| `saveWorkflow` | `(id: string \| null, name, canvas) => string` | INSERT (null id) or UPDATE (existing id) |
| `getUserWorkflows` | `() => { id, name, updatedAt }[]` | SELECT WHERE userId ORDER BY updatedAt DESC |
| `loadWorkflow` | `(id) => { id, name, canvas }` | SELECT WHERE id AND userId, throws if not found |
| `duplicateWorkflow` | `(id) => string` | SELECT source, INSERT copy with '(copy)' appended |
| `deleteWorkflow` | `(id) => void` | DELETE WHERE id AND userId |
| `renameWorkflow` | `(id, name) => void` | UPDATE name + updatedAt WHERE id AND userId |

### Auth Gate Pattern (from Phase 1 conventions)

Every action starts with:
```typescript
const session = await auth()
if (!session?.user?.id) throw new Error("Unauthorized")
```

This matches the pattern established in `src/actions/credentials.ts`.

### Ownership Scoping

All queries use `and(eq(workflows.id, workflowId), eq(workflows.userId, session.user.id))` to ensure users can only access their own workflows. This prevents IDOR vulnerabilities at the database query layer.

### JSONB Handling

The `canvas` parameter is passed directly to Drizzle without `JSON.stringify()`. Drizzle handles JSONB serialization internally — wrapping in JSON.stringify would double-encode the value.

## Verification Results

- `npx tsc --noEmit`: PASS (0 errors)
- `'use server'` directive: present at line 1
- All 6 functions exported: confirmed
- All 6 functions auth-gated: confirmed (6 `await auth()` calls)
- No JSON.stringify on canvas: confirmed

## Deviations from Plan

None - plan executed exactly as written.

## Self-Check: PASSED

- [x] `src/actions/workflows.ts` exists
- [x] File starts with `"use server"`
- [x] 6 exported async functions: saveWorkflow, getUserWorkflows, loadWorkflow, duplicateWorkflow, deleteWorkflow, renameWorkflow
- [x] 6 auth() checks — one per function
- [x] canvas passed directly to Drizzle (no JSON.stringify)
- [x] Task 1 commit: `a76774e`
