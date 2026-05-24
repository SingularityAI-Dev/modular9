'use client'

import { createContext, useContext } from 'react'

/**
 * Canvas-scoped current user id, threaded from the Server Component page
 * down to client components like SpecialistNode and LogicTab so they can
 * tag telemetry events with a real user id.
 *
 * Falls back to GUEST_USER_ID ('00000000-0000-0000-0000-000000000000')
 * when the user isn't authenticated — matches the project's sentinel
 * convention (see src/lib/auth.ts).
 */
const UserIdContext = createContext<string>('00000000-0000-0000-0000-000000000000')

export const UserIdProvider = UserIdContext.Provider

export function useUserId(): string {
  return useContext(UserIdContext)
}
