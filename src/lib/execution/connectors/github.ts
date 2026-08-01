/**
 * GitHub connector.
 *
 *
 * Read actions are capped well below model context limits because connector
 * output flows verbatim into the downstream node's prompt.
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall } from "./http"

export const GITHUB_MAX_FILE_CHARS = 65_536 // ~16k tokens per file
export const GITHUB_MAX_TOTAL_CHARS = 262_144 // ~64k tokens per get_contents call
export const GITHUB_MAX_TREE_ENTRIES = 2_000

/** Encode a repo path segment-by-segment so slashes survive but spaces etc. don't break the URL. */
export function encodeRepoPath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

export async function executeGitHub(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'GitHub token is required' }

  const repo = config.params.repo // owner/repo
  if (!repo) return { success: false, data: null, raw: 'Repository (owner/repo) is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  }

  const base = `https://api.github.com/repos/${repo}`

  switch (config.action) {
    case 'create_issue':
      return apiCall(`${base}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: config.params.title || 'New Issue',
          body: upstream || config.params.body || '',
          labels: config.params.labels ? config.params.labels.split(',').map((l) => l.trim()) : [],
        }),
      }, signal, timeout)

    case 'add_pr_comment':
      return apiCall(`${base}/issues/${config.params.pr_number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: upstream || config.params.body || '' }),
      }, signal, timeout)

    case 'comment_issue':
      // Same endpoint family as add_pr_comment — GitHub treats PRs as issues
      return apiCall(`${base}/issues/${config.params.issue_number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: upstream || config.params.body || '' }),
      }, signal, timeout)

    case 'create_pr':
      return apiCall(`${base}/pulls`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: config.params.title || 'New PR',
          body: upstream || config.params.body || '',
          head: config.params.head || '',
          base: config.params.base || 'main',
        }),
      }, signal, timeout)

    case 'get_pr_diff':
      return apiCall(`${base}/pulls/${config.params.pr_number}`, {
        method: 'GET',
        headers: { ...headers, Accept: 'application/vnd.github.diff' },
      }, signal, timeout)

    case 'get_contents': {
      // Read real source so downstream specialists analyze actual code, not
      // generated guesses. Comma-separated paths supported ("tree + selected
      // files" pattern); a directory path yields an entry listing. Output is
      // plain text so the worker passes it verbatim as the next node's input.
      const refQuery = config.params.ref ? `?ref=${encodeURIComponent(config.params.ref)}` : ''
      const paths = (config.params.path || '')
        .split(',')
        .map((p) => p.trim().replace(/^\/+/, ''))
        .filter(Boolean)
      if (paths.length === 0) paths.push('') // blank path = repo root listing

      const sections: string[] = []
      let total = 0
      for (const path of paths) {
        const res = await apiCall(`${base}/contents/${encodeRepoPath(path)}${refQuery}`, {
          method: 'GET',
          headers,
        }, signal, timeout)
        if (!res.success) {
          return { success: false, data: null, raw: `get_contents failed for "${path || '/'}": ${res.raw}` }
        }

        const entry = res.data
        if (Array.isArray(entry)) {
          // Directory: list entries so the model can pick files to read next
          const listing = entry
            .map((e) => {
              const it = e as { type?: string; path?: string; size?: number }
              return `${it.type === 'dir' ? 'dir ' : 'file'}  ${it.path ?? ''}${it.type === 'file' && it.size != null ? ` (${it.size} bytes)` : ''}`
            })
            .join('\n')
          sections.push(`=== ${path || '/'} (directory) ===\n${listing}`)
        } else if (entry && typeof entry === 'object' && typeof (entry as { content?: unknown }).content === 'string') {
          let text = Buffer.from((entry as { content: string }).content, 'base64').toString('utf8')
          if (text.length > GITHUB_MAX_FILE_CHARS) {
            text = `${text.slice(0, GITHUB_MAX_FILE_CHARS)}\n... [truncated: file exceeds ${GITHUB_MAX_FILE_CHARS} chars]`
          }
          sections.push(`=== ${path} ===\n${text}`)
        } else {
          // Submodule / symlink / >1MB file (API omits content)
          sections.push(`=== ${path} ===\n[content unavailable: not a readable file, or larger than the GitHub contents API 1MB limit]`)
        }

        total += sections[sections.length - 1]!.length
        if (total > GITHUB_MAX_TOTAL_CHARS) {
          sections.push(`... [truncated: total content exceeds ${GITHUB_MAX_TOTAL_CHARS} chars; remaining paths skipped]`)
          break
        }
      }

      const out = sections.join('\n\n')
      return { success: true, data: out, raw: out }
    }

    case 'get_tree': {
      // Recursive file listing for repo structure — pair with get_contents
      // to ground analysis workflows in the actual repo layout.
      const treeRef = config.params.ref || 'HEAD'
      const res = await apiCall(`${base}/git/trees/${encodeURIComponent(treeRef)}?recursive=1`, {
        method: 'GET',
        headers,
      }, signal, timeout)
      if (!res.success) return res

      const tree = (res.data as { tree?: { path?: string; type?: string }[] })?.tree ?? []
      const blobs = tree.filter((e) => e.type === 'blob' && e.path)
      const capped = blobs.slice(0, GITHUB_MAX_TREE_ENTRIES)
      let out = `Repository file tree for ${repo} @ ${treeRef} (${blobs.length} files):\n`
      out += capped.map((e) => e.path).join('\n')
      if (blobs.length > GITHUB_MAX_TREE_ENTRIES) {
        out += `\n... [truncated: ${blobs.length - GITHUB_MAX_TREE_ENTRIES} more files]`
      }
      return { success: true, data: out, raw: out }
    }

    default:
      return { success: false, data: null, raw: `Unknown GitHub action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Slack
// ---------------------------------------------------------------------------
