/**
 * Evidence filter — deterministic verification for security-scanner outputs.
 *
 * The four security specialist plugins are prompted (EVIDENCE CONTRACT in their
 * plugin.json systemPrompt) to emit findings as `### FINDING:` sections, each
 * containing an `EVIDENCE: <file>:<line>` line and a fenced code block quoting
 * the offending code VERBATIM from the node's upstream input.
 *
 * This module enforces that contract in code: a finding whose quoted snippet
 * cannot be located in the upstream source content is dropped before the output
 * flows downstream, so the synthesis node (and ultimately the created issue)
 * only ever receives findings that cite real code.
 *
 * Verification is pure string matching — no LLM involvement. The LOGIC.md
 * quality-gate path cannot host this check because compiled gate validators
 * receive only the LLM output, never the upstream input (see
 * logic-middleware.getQualityGateOpts), hence a post-parse filter in the
 * executors.
 */

/**
 * Plugins whose outputs are subject to evidence verification.
 * audit-project is the generic code auditor (it is the code-level scanner in
 * security workflows); security-guidance is the synthesis node — its findings
 * are verified against ITS input (the scanner outputs), so a quote survives
 * only if it was carried through from an already-verified scanner finding.
 */
export const EVIDENCE_BOUND_PLUGIN_IDS: ReadonlySet<string> = new Set([
  'security-auditor',
  'dependency-scanner',
  'secrets-detector',
  'threat-modeler',
  'audit-project',
  'security-guidance',
])

export interface EvidenceFilterResult {
  /** Output with unverifiable findings removed (and a drop note appended when any were). */
  text: string
  /** Number of finding sections dropped. */
  dropped: number
  /** Number of finding sections kept. */
  kept: number
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const collapseWs = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * True when the quoted snippet appears in the source.
 * Matching order:
 *   1. raw verbatim substring
 *   2. whitespace-collapsed substring (models often trim indentation)
 * Runs of 4+ asterisks are treated as masked-secret wildcards (the
 * secrets-detector is required to mask secret values in its quotes).
 */
export function snippetAppearsInSource(snippet: string, source: string): boolean {
  const raw = snippet.trim()
  if (!raw) return false

  if (/\*{4,}/.test(raw)) {
    const parts = raw.split(/\*{4,}/)
    const rawRx = new RegExp(parts.map(escapeRegExp).join('[\\s\\S]{0,120}'))
    if (rawRx.test(source)) return true
    const collapsedRx = new RegExp(parts.map((p) => escapeRegExp(collapseWs(p))).join('.{0,120}'))
    return collapsedRx.test(collapseWs(source))
  }

  if (source.includes(raw)) return true
  return collapseWs(source).includes(collapseWs(raw))
}

/** Extracts the first fenced code block's content from a finding section. */
function extractFencedSnippet(section: string): string | null {
  const m = section.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/)
  return m ? m[1]! : null
}

/**
 * Drops `### FINDING` sections whose fenced evidence snippet does not appear
 * verbatim in the upstream source. Content before the first finding section
 * (executive summary etc.) and output without any finding sections pass
 * through untouched — the prompts force the section format, and a scanner
 * that emitted no findings has nothing to verify.
 */
export function applyEvidenceFilter(output: string, source: string | null): EvidenceFilterResult {
  if (!source || !output.includes('### FINDING')) {
    return { text: output, dropped: 0, kept: 0 }
  }

  const sections = output.split(/(?=^###\s*FINDING)/m)
  const preamble = sections[0]!
  const findings = sections.slice(1)

  const keptSections: string[] = []
  let dropped = 0

  for (const section of findings) {
    const snippet = extractFencedSnippet(section)
    if (snippet !== null && snippetAppearsInSource(snippet, source)) {
      keptSections.push(section)
    } else {
      dropped++
    }
  }

  let text = [preamble, ...keptSections].join('')
  if (dropped > 0) {
    text +=
      `\n\n[evidence-filter] ${dropped} finding(s) removed: ` +
      `quoted evidence was missing or not present verbatim in the provided source.`
  }

  return { text, dropped, kept: keptSections.length }
}
