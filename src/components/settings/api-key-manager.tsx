"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Copy, Trash2, Plus, Key } from "lucide-react"

interface ApiKeyRecord {
  id: string
  name: string
  createdAt: string
  lastUsedAt: string | null
}

/**
 * Client-side API key manager. Renders:
 *  - a "create new key" form (POST /api/api-keys)
 *  - a one-time display of the freshly-created plaintext key
 *  - a list of existing keys with revoke action (DELETE /api/api-keys)
 *
 * The /api/api-keys endpoint is session-auth only — a user cannot use a Bearer
 * token to create or delete another Bearer token (T-21-05).
 */
export function ApiKeyManager() {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([])
  const [newKeyName, setNewKeyName] = useState("")
  const [newKeyValue, setNewKeyValue] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const fetchKeys = useCallback(async () => {
    const res = await fetch("/api/api-keys")
    if (res.ok) setKeys(await res.json())
  }, [])

  useEffect(() => {
    void fetchKeys()
  }, [fetchKeys])

  const createKey = async () => {
    if (!newKeyName.trim()) return
    setLoading(true)
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() }),
      })
      if (res.ok) {
        const data = await res.json()
        setNewKeyValue(data.key)
        setNewKeyName("")
        await fetchKeys()
      }
    } finally {
      setLoading(false)
    }
  }

  const revokeKey = async (id: string) => {
    await fetch("/api/api-keys", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    })
    await fetchKeys()
  }

  const copyToClipboard = (text: string) => {
    void navigator.clipboard.writeText(text)
  }

  return (
    <div className="space-y-6">
      {/* Create new key */}
      <div className="rounded-lg border border-border p-4 space-y-3">
        <h3 className="text-sm font-medium text-foreground">Create New Key</h3>
        <div className="flex gap-2">
          <Input
            placeholder="Key name (e.g. Claude Code)"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void createKey()
            }}
          />
          <Button
            onClick={() => void createKey()}
            disabled={loading || !newKeyName.trim()}
            size="sm"
          >
            <Plus className="h-4 w-4 mr-1" /> Create
          </Button>
        </div>
      </div>

      {/* Show newly created key (once) */}
      {newKeyValue && (
        <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-4 space-y-2">
          <p className="text-sm font-medium text-green-400">
            Key created — copy it now. It will not be shown again.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs font-mono bg-muted px-3 py-2 rounded break-all">
              {newKeyValue}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => copyToClipboard(newKeyValue)}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setNewKeyValue(null)}
            className="text-xs text-muted-foreground"
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Existing keys */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-foreground">Your Keys</h3>
        {keys.length === 0 ? (
          <p className="text-sm text-muted-foreground">No API keys yet.</p>
        ) : (
          keys.map((k) => (
            <div
              key={k.id}
              className="flex items-center justify-between rounded-lg border border-border p-3"
            >
              <div className="flex items-center gap-3">
                <Key className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium text-foreground">{k.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Created {new Date(k.createdAt).toLocaleDateString()}
                    {k.lastUsedAt &&
                      ` · Last used ${new Date(k.lastUsedAt).toLocaleDateString()}`}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void revokeKey(k.id)}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
