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
 * Builds the masked-secret wildcard regex: runs of 4+ asterisks in the snippet
 * become a bounded any-character window. `collapsed` swaps in the
 * whitespace-collapsed variant matched against a collapsed source.
 */
function maskedWildcardRegex(snippet: string, collapsed = false): RegExp {
  const parts = snippet.split(/\*{4,}/)
  return collapsed
    ? new RegExp(parts.map((p) => escapeRegExp(collapseWs(p))).join('.{0,120}'))
    : new RegExp(parts.map(escapeRegExp).join('[\\s\\S]{0,120}'))
}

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
    if (maskedWildcardRegex(raw).test(source)) return true
    return maskedWildcardRegex(raw, true).test(collapseWs(source))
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
 * One `=== <path> ===` region of a multi-file source blob (github get_contents
 * format), or the whole source when no markers are present (path: null).
 * contentStart/contentEnd are character offsets into the source; line 1 of the
 * file is the first line at contentStart.
 */
interface SourceSection {
  path: string | null
  contentStart: number
  contentEnd: number
}

/**
 * Splits a multi-file source blob into sections at `=== <path> ===` markers.
 * A content line that itself looks like `=== title ===` (RST headings,
 * doctests) is indistinguishable from a real marker and will skew line bases
 * after it; verification is unaffected.
 */
function parseSourceSections(source: string): SourceSection[] {
  const markerRx = /^=== (.+?) ===$/gm
  const markers: Array<{ path: string; markerStart: number; contentStart: number }> = []
  let m: RegExpExecArray | null
  while ((m = markerRx.exec(source)) !== null) {
    markers.push({
      path: m[1]!,
      markerStart: m.index,
      contentStart: Math.min(m.index + m[0]!.length + 1, source.length),
    })
  }
  if (markers.length === 0) {
    return [{ path: null, contentStart: 0, contentEnd: source.length }]
  }
  return markers.map((mk, i) => ({
    path: mk.path,
    contentStart: mk.contentStart,
    contentEnd: i + 1 < markers.length ? markers[i + 1]!.markerStart : source.length,
  }))
}

/** Cited paths and section markers may be rooted differently; match exact or suffix. */
function pathMatchesSection(sectionPath: string, citedPath: string): boolean {
  return (
    sectionPath === citedPath ||
    sectionPath.endsWith('/' + citedPath) ||
    citedPath.endsWith('/' + sectionPath)
  )
}

const countNewlines = (s: string): number => (s.match(/\n/g) ?? []).length

/** 1-based line range of a snippet match, relative to its enclosing file. */
interface LocatedRange {
  start: number
  end: number
}

/** A located snippet match plus the path of the section that contains it. */
interface LocatedSnippet {
  range: LocatedRange
  /** Section path the match landed in; null for markerless (whole-blob) source. */
  sectionPath: string | null
}

function offsetToRange(
  source: string,
  sections: SourceSection[],
  offset: number,
  matchedText: string,
): LocatedSnippet {
  let base = 0
  let sectionPath: string | null = null
  for (const s of sections) {
    if (s.contentStart <= offset) {
      base = s.contentStart
      sectionPath = s.path
    }
  }
  const start = 1 + countNewlines(source.slice(base, offset))
  return { range: { start, end: start + countNewlines(matchedText) }, sectionPath }
}

/**
 * Line-wise locate within one section: collapse each source line and find a
 * contiguous run matching the collapsed non-empty snippet lines in order
 * (empty source lines inside the run are skipped). Returns a range relative
 * to the section's file, or null.
 */
function locateLineWise(snippetLines: string[], sectionText: string): LocatedRange | null {
  const srcLines = sectionText.split('\n').map(collapseWs)
  for (let i = 0; i < srcLines.length; i++) {
    if (srcLines[i] !== snippetLines[0]) continue
    let si = i
    let matched = 0
    while (si < srcLines.length && matched < snippetLines.length) {
      if (srcLines[si] === snippetLines[matched]) {
        matched++
        si++
      } else if (srcLines[si] === '') {
        si++
      } else {
        break
      }
    }
    if (matched === snippetLines.length) return { start: i + 1, end: si }
  }
  return null
}

/**
 * Deterministically locates a verified snippet in the source. Prefers the
 * section whose path matches the cited path; falls back to the whole source.
 * Returns the 1-based line range relative to the enclosing file (section)
 * plus that section's path so the caller can detect cross-section matches.
 * Returns null when the snippet verified only through a collapsed or masked
 * edge case that no offset or line run can pin down.
 */
function locateSnippetRange(
  snippet: string,
  source: string,
  sections: SourceSection[],
  citedPath: string,
): LocatedSnippet | null {
  const trimmed = snippet.trim()
  if (!trimmed) return null

  const cited = sections.find((s) => s.path !== null && pathMatchesSection(s.path, citedPath))

  if (/\*{4,}/.test(trimmed)) {
    const rx = maskedWildcardRegex(trimmed)
    if (cited) {
      const m = rx.exec(source.slice(cited.contentStart, cited.contentEnd))
      if (m) return offsetToRange(source, sections, cited.contentStart + m.index, m[0])
    }
    const m = rx.exec(source)
    if (m) return offsetToRange(source, sections, m.index, m[0])
    return null
  }

  // Raw verbatim, cited section first.
  if (cited) {
    const idx = source.indexOf(trimmed, cited.contentStart)
    if (idx !== -1 && idx + trimmed.length <= cited.contentEnd) {
      return offsetToRange(source, sections, idx, trimmed)
    }
  }
  const idx = source.indexOf(trimmed)
  if (idx !== -1) return offsetToRange(source, sections, idx, trimmed)

  // Collapsed-whitespace fallback: line-wise run matching, cited section first.
  const snippetLines = trimmed
    .split('\n')
    .map(collapseWs)
    .filter((l) => l !== '')
  const order = cited ? [cited, ...sections.filter((s) => s !== cited)] : sections
  for (const s of order) {
    const range = locateLineWise(snippetLines, source.slice(s.contentStart, s.contentEnd))
    if (range) return { range, sectionPath: s.path }
  }
  return null
}

const EVIDENCE_LINE_RX = /^EVIDENCE:[ \t]*(.+)$/m

/**
 * Rewrites a kept finding's EVIDENCE line with the line range recomputed from
 * the verbatim quote's actual position in the source. Model-cited line numbers
 * are always model-invented; never trust them. If the snippet verified but
 * cannot be located, or it was located only in a section whose path does not
 * match the cited path (so the recomputed line would belong to a different
 * file), the line suffix is removed entirely: a missing number is honest, a
 * fabricated one is not.
 */
function rewriteEvidenceLine(
  section: string,
  snippet: string,
  source: string,
  sourceSections: SourceSection[],
): string {
  const m = section.match(EVIDENCE_LINE_RX)
  if (!m) return section

  const tail = m[1]!.trim()
  const colonIdx = tail.lastIndexOf(':')
  let citedPath = tail
  if (colonIdx > 0 && /^\d+(-\d+)?$/.test(tail.slice(colonIdx + 1))) {
    citedPath = tail.slice(0, colonIdx)
  }

  const located = locateSnippetRange(snippet, source, sourceSections, citedPath)
  const crossSection =
    located !== null &&
    located.sectionPath !== null &&
    !pathMatchesSection(located.sectionPath, citedPath)
  let rewritten = `EVIDENCE: ${citedPath}`
  if (located && !crossSection) {
    const { start, end } = located.range
    rewritten = `EVIDENCE: ${citedPath}:${start === end ? start : `${start}-${end}`}`
  }
  return section.replace(EVIDENCE_LINE_RX, () => rewritten)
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
  const sourceSections = parseSourceSections(source)

  const keptSections: string[] = []
  let dropped = 0

  for (const section of findings) {
    const snippet = extractFencedSnippet(section)
    if (snippet !== null && snippetAppearsInSource(snippet, source)) {
      keptSections.push(rewriteEvidenceLine(section, snippet, source, sourceSections))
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
