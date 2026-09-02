"use client"
/**
 * Shared client-side accessor for the tenant's live model catalog.
 *
 * Every specialist node on a canvas renders its own model picker, so the fetch
 * is memoised at module scope: one in-flight request per page, shared by every
 * subscriber, refreshed only when something explicitly invalidates it (a key
 * change on the settings page, or a manual refresh).
 */
import { useEffect, useState } from "react"

export interface CatalogModel {
  value: string
  label: string
}

export interface CatalogGroup {
  provider: string
  label: string
  models: CatalogModel[]
  error?: string
}

export type CatalogState =
  | { status: "loading" }
  | { status: "ready"; groups: CatalogGroup[] }
  | { status: "error"; message: string }

let inFlight: Promise<CatalogState> | null = null
let current: CatalogState = { status: "loading" }
const subscribers = new Set<(state: CatalogState) => void>()

function publish(state: CatalogState) {
  current = state
  for (const notify of subscribers) notify(state)
}

function load(): Promise<CatalogState> {
  if (inFlight) return inFlight
  inFlight = (async (): Promise<CatalogState> => {
    try {
      const response = await fetch("/api/models", { cache: "no-store" })
      if (!response.ok) throw new Error(`Model catalog request failed (${response.status})`)
      const body = (await response.json()) as { groups: CatalogGroup[] }
      const state: CatalogState = { status: "ready", groups: body.groups }
      publish(state)
      return state
    } catch (error) {
      const state: CatalogState = {
        status: "error",
        message: error instanceof Error ? error.message : "Could not load models.",
      }
      publish(state)
      return state
    }
  })()
  return inFlight
}

/** Forces the next subscriber to refetch. */
export function invalidateClientModelCatalog(): void {
  inFlight = null
  publish({ status: "loading" })
  void load()
}

export function useModelCatalog(): CatalogState {
  const [state, setState] = useState<CatalogState>(current)

  useEffect(() => {
    subscribers.add(setState)
    setState(current)
    void load()
    return () => {
      subscribers.delete(setState)
    }
  }, [])

  return state
}
