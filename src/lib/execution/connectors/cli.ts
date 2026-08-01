/**
 * Connectors that spawn a local CLI: Claude Code and NotebookLM.
 *
 *
 * These run server-side with host privileges, so both spawn via argv execFile
 * and validate every interpolated parameter BEFORE the spawn. Never reach for
 * exec() with string interpolation here (Brief 003, e7e797a).
 */

import { execSync } from "child_process"
import path from "node:path"
import type { ConnectorConfig, ConnectorResult } from "./types"
import { getErrorMessage } from "@/lib/error-message"

// Resolve the absolute path to the claude CLI at module load time.
// Strategy 1: CLAUDE_CLI_PATH env var (explicit override — useful for IDE launches).
// Strategy 2: zsh login shell (sources ~/.zprofile, works even when the parent process
//   was launched with a stripped PATH from an IDE/non-login shell).
// Strategy 3: plain `which claude` (inherits process.env.PATH).
// Strategy 4: null — prod/CI without the CLI; execFile falls back to the bare 'claude'
//   string, giving an ENOENT that the classifier surfaces as a friendly "not found" message.
export let CLAUDE_CLI_PATH: string | null = process.env.CLAUDE_CLI_PATH?.trim() || null
if (!CLAUDE_CLI_PATH) {
  try {
    const resolved = execSync('/bin/zsh -l -c "which claude"', { encoding: 'utf8' }).trim()
    CLAUDE_CLI_PATH = resolved || null
  } catch {
    try {
      const resolved = execSync('which claude', { shell: '/bin/sh', encoding: 'utf8' }).trim()
      CLAUDE_CLI_PATH = resolved || null
    } catch {
      CLAUDE_CLI_PATH = null
    }
  }
}
console.log(`[claude-code] CLAUDE_CLI_PATH: ${CLAUDE_CLI_PATH ?? '(unresolved)'}`)

export const CLAUDE_ENV_ALLOWLIST = [
  'PATH', 'HOME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TERM', 'TMPDIR', 'TZ',
  'USER', 'LOGNAME', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS',
  'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME',
] as const

export function buildClaudeEnv(): NodeJS.ProcessEnv {
  // Empty-object cast: this repo's ProcessEnv augmentation makes NODE_ENV a
  // required key, but the child env is deliberately built from the allow-list
  // only, so NODE_ENV is intentionally not carried over.
  const env = {} as NodeJS.ProcessEnv
  for (const key of CLAUDE_ENV_ALLOWLIST) {
    const value = process.env[key]
    if (value !== undefined) env[key] = value
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue
    if (/^(ANTHROPIC_|CLAUDE_)/.test(key)) env[key] = value
  }
  return env
}

export async function executeClaudeCode(
  config: ConnectorConfig,
  upstream: string,
  _signal?: AbortSignal,
  _timeout?: number
): Promise<ConnectorResult> {
  const { execFile } = await import('child_process')
  const { promisify } = await import('util')
  const execFileAsync = promisify(execFile)

  // Build the prompt based on the action
  let prompt = upstream || ''
  switch (config.action) {
    case 'generate_code': {
      const language = config.params.language || 'typescript'
      prompt = `Generate ${language} code for the following:\n\n${upstream}`
      break
    }
    case 'review_code': {
      prompt = `Review the following code. Identify bugs, security issues, performance problems, and suggest improvements:\n\n${upstream}`
      break
    }
    case 'prompt':
    default:
      // Use upstream directly as the prompt
      break
  }

  if (!prompt.trim()) {
    return { success: false, data: null, raw: 'No prompt provided. Connect an upstream node or provide input.' }
  }

  // Build CLI args
  const args: string[] = [
    '-p', prompt,
    '--output-format', 'json',
  ]

  // Optional model
  if (config.auth.model) {
    args.push('--model', config.auth.model)
  }

  // Optional effort
  if (config.auth.effort) {
    args.push('--effort', config.auth.effort)
  }

  // Optional permission mode, allow-listed. 'default' skips the flag (as today);
  // 'plan'/'acceptEdits' forward; 'bypassPermissions' or anything unrecognised is
  // rejected loudly rather than silently dropped.
  const permissionMode = config.auth.permission_mode
  if (permissionMode && permissionMode !== 'default') {
    if (permissionMode !== 'plan' && permissionMode !== 'acceptEdits') {
      return { success: false, data: null, raw: `permission_mode '${permissionMode}' is not allowed` }
    }
    args.push('--permission-mode', permissionMode)
  }

  // Optional budget cap
  if (config.auth.max_budget) {
    args.push('--max-budget-usd', config.auth.max_budget)
  }

  // Optional working directory, constrained to CLAUDE_CODE_WORKSPACE_ROOT.
  // Unset root drops the flag entirely (secure default). A set root forwards only
  // an absolute path with no '..' segment that resolves inside the root; any escape
  // is rejected. The root is normalized by stripping trailing separators so a
  // configured "/workspace/" still matches "/workspace/project".
  if (config.params.add_dir) {
    const addDir = config.params.add_dir
    const addDirRoot = process.env.CLAUDE_CODE_WORKSPACE_ROOT?.replace(/[\\/]+$/, '')
    if (addDirRoot) {
      const hasParentSegment = addDir.split(path.sep).includes('..')
      const resolved = path.resolve(addDir)
      const withinRoot = resolved === addDirRoot || resolved.startsWith(addDirRoot + path.sep)
      if (path.isAbsolute(addDir) && !hasParentSegment && withinRoot) {
        args.push('--add-dir', addDir)
      } else {
        return { success: false, data: null, raw: 'add_dir outside allowed workspace root' }
      }
    }
  }

  const claudeBin = CLAUDE_CLI_PATH ?? 'claude'

  // The dispatcher passes _timeout already in MILLISECONDS (30_000). The old
  // `(_timeout || 120) * 1000` multiplied ms by 1000 again (8h20m). Default 120s.
  const timeoutMs = _timeout || 120_000

  try {
    const { stdout, stderr } = await execFileAsync(claudeBin, args, {
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024, // 10MB
      env: buildClaudeEnv(),
      // Honor the run-level abort: a user cancel kills the child process
      // instead of letting it run to completion unobserved.
      signal: _signal,
    })

    const output = stdout || stderr || ''

    // Try to parse JSON output
    let data: unknown = null
    try {
      data = JSON.parse(output)
    } catch {
      data = { text: output }
    }

    // Extract the result text from the JSON response
    let resultText = output
    if (data && typeof data === 'object' && 'result' in (data as Record<string, unknown>)) {
      resultText = String((data as Record<string, unknown>).result)
    }

    return { success: true, data, raw: resultText }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)

    // Run-level abort: surface the abort REASON (e.g. "Execution cancelled by
    // user") so the error normalizer classifies cancellation, not timeout.
    if (_signal?.aborted) {
      const reason = _signal.reason
      const reasonMsg = reason instanceof Error ? reason.message : String(reason ?? 'Aborted by caller')
      return { success: false, data: null, raw: reasonMsg }
    }

    // Only report "CLI not found" when spawn itself failed because the binary
    // doesn't exist — not for ENOENT errors from --add-dir or other paths.
    const isSpawnEnoent =
      CLAUDE_CLI_PATH === null &&
      (err as NodeJS.ErrnoException).code === 'ENOENT' &&
      ((err as NodeJS.ErrnoException).syscall?.startsWith('spawn') ?? false)
    if (isSpawnEnoent) {
      return { success: false, data: null, raw: 'Claude CLI not found. Install with: npm install -g @anthropic-ai/claude-code' }
    }

    if (message.includes('timed out') || message.includes('TIMEOUT') || (err as NodeJS.ErrnoException)?.code === 'ETIMEDOUT') {
      return { success: false, data: null, raw: `Claude CLI timed out after ${Math.round(timeoutMs / 1000)}s` }
    }

    // Include stderr if available
    const stderr = (err as { stderr?: string })?.stderr
    const fullMessage = stderr ? `${message}\n\nstderr: ${stderr}` : message

    return { success: false, data: null, raw: fullMessage }
  }
}

// ---------------------------------------------------------------------------
// Browserbase
// ---------------------------------------------------------------------------

export const VIDEO_STYLES = ['whiteboard', 'cinematic'] as const
export const QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard'] as const
// Anchored to an alphanumeric first char so a leading '-' (which argv would hand
// the CLI as a flag, e.g. -h / --help) is rejected, along with every shell
// metacharacter that the old exec() path would have evaluated.
export const isValidNotebookId = (s: string) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(s)
export const isAllowed = (v: string, set: readonly string[]) => set.includes(v)

export async function executeNotebookLM(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const { execFile } = await import('child_process')
  const { promisify } = await import('util')
  const execFileAsync = promisify(execFile)
  const cliTimeout = timeout || 120_000

  // Single argv invocation of the notebooklm CLI. execFile on the bare name still
  // does PATH resolution (no regression versus the old shell path) but never
  // spawns a shell, so no argument can be interpreted as a shell metacharacter.
  async function runNb(argv: string[]): Promise<ConnectorResult> {
    try {
      if (signal?.aborted) return { success: false, data: null, raw: 'Aborted by caller' }
      const { stdout, stderr } = await execFileAsync('notebooklm', argv, { timeout: cliTimeout })
      const output = stdout.trim()
      let data: unknown = output
      try { data = JSON.parse(output) } catch { /* keep as string */ }
      return { success: true, data, raw: output || stderr || 'OK' }
    } catch (err) {
      const base = getErrorMessage(err) || 'CLI command failed'
      const errStderr =
        err && typeof err === 'object' && 'stderr' in err
          ? (err as { stderr?: unknown }).stderr
          : undefined
      const stderr = errStderr ? `\n\nstderr: ${String(errStderr)}` : ''
      return { success: false, data: null, raw: `${base}${stderr}`.slice(0, 500) }
    }
  }

  // Models the old shell '&&' as two sequential awaited CLI processes:
  // 'notebooklm use <id>' persists the selection, then the action runs. Short
  // circuits on selection failure, exactly as '&&' did.
  async function selectThen(id: string, actionArgv: string[]): Promise<ConnectorResult> {
    const sel = await runNb(['use', id])
    if (!sel.success) return sel
    return runNb(actionArgv)
  }

  switch (config.action) {
    case 'create_notebook': {
      const title = config.params.title || upstream || 'Untitled'
      return runNb(['create', title])
    }

    case 'add_source': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const source = config.params.source_url || upstream
      if (!source) return { success: false, data: null, raw: 'source_url or upstream content is required' }
      return selectThen(notebookId, ['source', 'add', source])
    }

    case 'ask': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const question = upstream || config.params.question || 'Summarize the sources'
      return selectThen(notebookId, ['ask', question])
    }

    case 'generate_audio': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const instructions = upstream || config.params.instructions || ''
      const actionArgv = instructions
        ? ['generate', 'audio', instructions, '--wait']
        : ['generate', 'audio', '--wait']
      return selectThen(notebookId, actionArgv)
    }

    case 'generate_video': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const style = config.params.style || 'whiteboard'
      if (!isAllowed(style, VIDEO_STYLES)) return { success: false, data: null, raw: `Invalid style. Allowed: ${VIDEO_STYLES.join(', ')}` }
      return selectThen(notebookId, ['generate', 'video', '--style', style, '--wait'])
    }

    case 'generate_quiz': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const difficulty = config.params.difficulty || 'medium'
      if (!isAllowed(difficulty, QUIZ_DIFFICULTIES)) return { success: false, data: null, raw: `Invalid difficulty. Allowed: ${QUIZ_DIFFICULTIES.join(', ')}` }
      return selectThen(notebookId, ['generate', 'quiz', '--difficulty', difficulty])
    }

    case 'generate_flashcards': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      return selectThen(notebookId, ['generate', 'flashcards'])
    }

    case 'list_notebooks': {
      return runNb(['metadata', '--json'])
    }

    default:
      return { success: false, data: null, raw: `Unknown NotebookLM action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Vertex AI / Gemini API
// ---------------------------------------------------------------------------
