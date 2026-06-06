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
