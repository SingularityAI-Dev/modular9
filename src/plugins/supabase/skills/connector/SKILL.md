---
name: Supabase Connector
description: Connect to Supabase — query Postgres, manage auth, invoke edge functions
---

# Supabase Connector

Bridges workflow nodes to a Supabase project.

## Capabilities

- **Database Queries**: SELECT, INSERT, UPDATE, DELETE via PostgREST
- **Auth Management**: Create/update users, verify tokens, manage sessions
- **Edge Functions**: Invoke Supabase Edge Functions with custom payloads
- **Storage**: Upload/download files from Supabase Storage buckets
- **Realtime**: Subscribe to table changes and broadcast events

## Configuration

| Field | Required | Description |
|-------|----------|-------------|
| `SUPABASE_URL` | Yes | Project URL (e.g. `https://xyz.supabase.co`) |
| `SUPABASE_ANON_KEY` | Yes | Anonymous/public key for client-side access |
| `SUPABASE_SERVICE_KEY` | No | Service role key for admin operations (bypasses RLS) |

## Usage

The connector translates upstream node output into Supabase API calls and returns structured results downstream.
