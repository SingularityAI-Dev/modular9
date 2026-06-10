import { describe, it, expect } from 'vitest'
import {
  applyEvidenceFilter,
  snippetAppearsInSource,
  EVIDENCE_BOUND_PLUGIN_IDS,
} from '@/lib/execution/evidence-filter'

const SOURCE = `=== nv_cli/tools/implementations.py ===
"""Core tool implementations."""

import subprocess

def execute_command(command: str) -> str:
    result = subprocess.run(command, shell=True, capture_output=True, text=True)
    return result.stdout

def web_fetch(url: str) -> str:
    import urllib.request
    with urllib.request.urlopen(url) as resp:
        return resp.read().decode()

API_TOKEN = "sk-test-1234567890abcdef"

DANGEROUS_PATTERNS = ["eval(", "exec("]
`

function finding(title: string, evidence: string, snippet: string): string {
  return `### FINDING: ${title}\nEVIDENCE: ${evidence}\n\`\`\`python\n${snippet}\n\`\`\`\nSeverity: high\n`
}

describe('snippetAppearsInSource', () => {
  it('matches raw verbatim substrings', () => {
    expect(snippetAppearsInSource('subprocess.run(command, shell=True', SOURCE)).toBe(true)
  })

  it('matches with collapsed whitespace (model trimmed indentation)', () => {
    expect(
      snippetAppearsInSource('result = subprocess.run(command, shell=True, capture_output=True, text=True)', SOURCE)
    ).toBe(true)
  })

  it('rejects code not in source', () => {
    expect(snippetAppearsInSource('eval(user_input)', SOURCE)).toBe(false)
  })

  it('rejects empty snippets', () => {
    expect(snippetAppearsInSource('   ', SOURCE)).toBe(false)
  })

  it('treats 4+ asterisk runs as masked-secret wildcards', () => {
    expect(snippetAppearsInSource('API_TOKEN = "sk-****cdef"', SOURCE)).toBe(true)
    expect(snippetAppearsInSource('DB_PASSWORD = "****"', SOURCE)).toBe(false)
  })
})

describe('applyEvidenceFilter', () => {
  it('keeps findings whose evidence is verbatim in source', () => {
    const output =
      '## Summary\nReal issues found.\n\n' +
      finding('Shell injection', 'nv_cli/tools/implementations.py:7', 'subprocess.run(command, shell=True, capture_output=True, text=True)')
    const r = applyEvidenceFilter(output, SOURCE)
    expect(r.kept).toBe(1)
    expect(r.dropped).toBe(0)
    expect(r.text).toContain('Shell injection')
    expect(r.text).not.toContain('[evidence-filter]')
  })

  it('drops fabricated findings and appends a drop note', () => {
    const output =
      '## Summary\n\n' +
      finding('Hardcoded AWS key', 'config.py:3', 'AWS_SECRET_KEY = "AKIA999FAKE"') +
      finding('Unsafe eval', 'app.py:10', 'eval(user_input)')
    const r = applyEvidenceFilter(output, SOURCE)
    expect(r.kept).toBe(0)
    expect(r.dropped).toBe(2)
    expect(r.text).not.toContain('Hardcoded AWS key')
    expect(r.text).not.toContain('Unsafe eval')
    expect(r.text).toContain('[evidence-filter] 2 finding(s) removed')
  })

  it('drops findings with no fenced evidence block', () => {
    const output = '## Summary\n\n### FINDING: Vague claim\nEVIDENCE: somewhere\nNo quote provided.\n'
    const r = applyEvidenceFilter(output, SOURCE)
    expect(r.dropped).toBe(1)
    expect(r.text).not.toContain('Vague claim')
  })

  it('keeps real findings while dropping fabricated ones in the same output', () => {
    const output =
      '## Summary\n\n' +
      finding('Unvalidated URL fetch', 'nv_cli/tools/implementations.py:11', 'with urllib.request.urlopen(url) as resp:') +
      finding('Invented CVE', 'requirements.txt:1', 'requests==2.19.0')
    const r = applyEvidenceFilter(output, SOURCE)
    expect(r.kept).toBe(1)
    expect(r.dropped).toBe(1)
    expect(r.text).toContain('Unvalidated URL fetch')
    expect(r.text).not.toContain('Invented CVE')
  })

  it('passes through output without finding sections untouched', () => {
    const output = '## Summary\nNo findings format used at all.'
    const r = applyEvidenceFilter(output, SOURCE)
    expect(r.text).toBe(output)
    expect(r.kept).toBe(0)
    expect(r.dropped).toBe(0)
  })

  it('passes through when source is null', () => {
    const output = finding('Anything', 'a.py:1', 'whatever()')
    const r = applyEvidenceFilter(output, null)
    expect(r.text).toBe(output)
    expect(r.dropped).toBe(0)
  })

  it('preserves the preamble before the first finding', () => {
    const output =
      '## Executive Summary\nChecked secrets: none found.\n\n' +
      finding('Fabricated', 'x.py:1', 'os.system(payload)')
    const r = applyEvidenceFilter(output, SOURCE)
    expect(r.text).toContain('Checked secrets: none found.')
  })
})

describe('applyEvidenceFilter line-number correction', () => {
  // 80 filler lines; the snippet of interest is planted at known line numbers.
  const utilsLines = Array.from({ length: 80 }, (_, i) => `# filler line ${i + 1}`)
  utilsLines[74] = 'subprocess.check_output(cmd, shell=True)' // line 75
  utilsLines[75] = 'log.warn("ran shell command")' // line 76
  utilsLines[76] = 'return out' // line 77
  const SECTIONED = `=== nvidia_cli/utils.py ===\n${utilsLines.join('\n')}\n`

  it('rewrites a model-invented line number to the actual line within the cited file', () => {
    const output =
      '## Summary\n\n' +
      finding('Shell exec', 'nvidia_cli/utils.py:51-62', 'subprocess.check_output(cmd, shell=True)')
    const r = applyEvidenceFilter(output, SECTIONED)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: nvidia_cli/utils.py:75')
    expect(r.text).not.toContain('51-62')
  })

  it('emits a start-end range for multi-line snippets', () => {
    const snippet =
      'subprocess.check_output(cmd, shell=True)\nlog.warn("ran shell command")\nreturn out'
    const output = '## Summary\n\n' + finding('Shell exec block', 'nvidia_cli/utils.py:12', snippet)
    const r = applyEvidenceFilter(output, SECTIONED)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: nvidia_cli/utils.py:75-77')
  })

  it('computes lines relative to source start for bare un-sectioned source', () => {
    const bare = 'import os\n\ndef run(payload):\n    os.system(payload)\n'
    const output = '## Summary\n\n' + finding('Command injection', 'app.py:99', 'os.system(payload)')
    const r = applyEvidenceFilter(output, bare)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: app.py:4')
    expect(r.text).not.toContain('app.py:99')
  })

  it('prefers the occurrence inside the cited file section over an identical earlier one', () => {
    const dup = 'token = load_token()'
    const twoSections =
      `=== other/dup.py ===\n# header\n${dup}\n` +
      '\n' +
      `=== pkg/target.py ===\n# a\n# b\n# c\n# d\n${dup}\n`
    const output = '## Summary\n\n' + finding('Token handling', 'pkg/target.py:2', dup)
    const r = applyEvidenceFilter(output, twoSections)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: pkg/target.py:5')
  })

  it('recovers the line range via line-wise matching when only the collapsed match passed', () => {
    const src = '=== svc/main.py ===\ndef handler(req):\n    q = req.args["q"]\n    db.execute(q)\n'
    // Model stripped the indentation, so the raw multi-line substring is absent.
    const output =
      '## Summary\n\n' + finding('SQL injection', 'svc/main.py:40', 'q = req.args["q"]\ndb.execute(q)')
    const r = applyEvidenceFilter(output, src)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: svc/main.py:2-3')
  })

  it('strips the line suffix when the snippet verified but cannot be located', () => {
    // Masked snippet passes only via the collapsed wildcard path: the raw
    // source breaks the line so neither raw exec nor line-wise matching lands.
    const src = '=== cfg.py ===\nTOKEN =\n  "abQQQQQQyz"\n'
    const output = '## Summary\n\n' + finding('Hardcoded token', 'cfg.py:9', 'TOKEN = "ab******yz"')
    const r = applyEvidenceFilter(output, src)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: cfg.py\n')
    expect(r.text).not.toContain('cfg.py:9')
  })

  it('handles a non-numeric EVIDENCE tail as a path with no line part', () => {
    const bare = 'alpha\nbeta\ngamma\n'
    const output = '## Summary\n\n' + finding('Vague but real', 'somewhere', 'beta')
    const r = applyEvidenceFilter(output, bare)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: somewhere:2')
  })

  it('strips the line suffix when the snippet is only found in a different section', () => {
    const twoSections =
      '=== other/dup.py ===\n# header\nleaked = fetch_secret()\n' +
      '\n' +
      '=== pkg/target.py ===\n# a\n# b\n# c\n'
    const output =
      '## Summary\n\n' + finding('Cross-cited token', 'pkg/target.py:3', 'leaked = fetch_secret()')
    const r = applyEvidenceFilter(output, twoSections)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: pkg/target.py\n')
    expect(r.text).not.toContain('pkg/target.py:')
  })

  it('treats a colon-present non-numeric tail as the whole path and appends the recomputed range', () => {
    // lastIndexOf rule: only a trailing numeric segment is a line part, so
    // "file.py:abc" stays intact as the path (Windows drive paths rely on this)
    // and the recomputed line is appended after it.
    const bare = 'alpha\nbeta\ngamma\n'
    const output = '## Summary\n\n' + finding('Odd tail', 'file.py:abc', 'beta')
    const r = applyEvidenceFilter(output, bare)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: file.py:abc:2')
  })

  it('reports the full span when a matched run crosses blank source lines', () => {
    // foo() is line 5, line 6 is blank, bar() is line 7: the range deliberately
    // spans the blank line, ending at the last matched source line.
    const src = 'l1\nl2\nl3\nl4\nfoo()\n\nbar()\n'
    const output = '## Summary\n\n' + finding('Blank span', 'main.py:1', 'foo()\nbar()')
    const r = applyEvidenceFilter(output, src)
    expect(r.kept).toBe(1)
    expect(r.text).toContain('EVIDENCE: main.py:5-7')
  })
})

describe('EVIDENCE_BOUND_PLUGIN_IDS', () => {
  it('covers the security specialists plus the code auditor and synthesis node', () => {
    expect([...EVIDENCE_BOUND_PLUGIN_IDS].sort()).toEqual([
      'audit-project',
      'dependency-scanner',
      'secrets-detector',
      'security-auditor',
      'security-guidance',
      'threat-modeler',
    ])
  })
})
