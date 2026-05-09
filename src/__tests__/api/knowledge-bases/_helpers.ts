import { vi } from "vitest"
import { NextResponse } from "next/server"

/** Mock factory for resolveAuthenticatedUserId — returns success by default */
export function mockResolveSessionUserId(userId = "user-test-uuid") {
  return vi.fn(async () => ({ userId }))
}

/** Mock factory returning the 401 unauth response */
export function mockResolveSessionUserIdUnauth() {
  return vi.fn(async () => ({
    response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
  }))
}

/** Sentinel userId mock — must trigger 401 path inside helper */
export const SENTINEL_USER_ID = "00000000-0000-0000-0000-000000000000"

/** Build a chainable Drizzle query mock returning a fixed array */
export function mockDbSelect<T>(rows: T[]) {
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(rows),
    then: (resolve: (v: T[]) => unknown) => resolve(rows),
  }
  return chain
}

/** Mock chainable db.insert/.update/.delete returning .returning() rows */
export function mockDbWrite<T>(returning: T[]) {
  const chain = {
    values: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(returning),
  }
  return chain
}

/** Mock createRedisClient returning an ioredis-shaped client with publish/rpush/expire/quit/disconnect */
export function mockRedisClient() {
  return {
    publish: vi.fn().mockResolvedValue(1),
    rpush: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
    quit: vi.fn().mockResolvedValue("OK"),
    disconnect: vi.fn(),
    subscribe: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
  }
}

/** Build a multipart Request fixture for upload tests */
export function buildMultipartRequest(opts: {
  url: string
  filename: string
  mimeType: string
  bytes: number
  sourceRef?: string
  contentLengthOverride?: number
}): Request {
  const buf = Buffer.alloc(opts.bytes, "a")
  const blob = new Blob([buf], { type: opts.mimeType })
  const form = new FormData()
  form.append("file", new File([blob], opts.filename, { type: opts.mimeType }))
  if (opts.sourceRef) form.append("sourceRef", opts.sourceRef)
  const req = new Request(opts.url, { method: "POST", body: form })
  if (opts.contentLengthOverride !== undefined) {
    Object.defineProperty(req.headers, "get", {
      value: (name: string) =>
        name.toLowerCase() === "content-length"
          ? String(opts.contentLengthOverride)
          : new Headers(req.headers).get(name),
    })
  }
  return req
}
