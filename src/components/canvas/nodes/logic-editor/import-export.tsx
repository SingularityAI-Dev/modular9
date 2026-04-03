'use client'

import { useState, useRef, useCallback } from 'react'
import { parse as yamlParse, stringify } from 'yaml'
import type { LogicSpec } from '@logic-md/core'
import { Button } from '@/components/ui/button'
import { Upload, Download, AlertCircle } from 'lucide-react'

function extractYamlFromFileContent(content: string): string {
  // Handle LOGIC.md files with YAML frontmatter between --- delimiters
  const frontmatterMatch = content.match(/^---\s*\n([\s\S]*?)\n---/)
  if (frontmatterMatch) {
    return frontmatterMatch[1]
  }
  // Fall back to treating the entire content as YAML
  return content
}

export function ImportExportBar({
  config,
  onImport,
}: {
  config: LogicSpec
  onImport: (config: LogicSpec) => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      const reader = new FileReader()
      reader.onload = () => {
        const content = reader.result as string

        let parsed: unknown
        try {
          const yamlContent = extractYamlFromFileContent(content)
          parsed = yamlParse(yamlContent)
        } catch (err) {
          const error = err as Error
          setImportError(`Failed to parse file: ${error.message}`)
          setTimeout(() => setImportError(null), 5000)
          return
        }

        // Basic validation
        if (typeof parsed !== 'object' || parsed === null) {
          setImportError('Invalid LOGIC.md file: content must be an object')
          setTimeout(() => setImportError(null), 5000)
          return
        }

        const spec = parsed as Record<string, unknown>
        if (!spec.spec_version || !spec.name) {
          setImportError('Invalid LOGIC.md file: missing required fields spec_version and name')
          setTimeout(() => setImportError(null), 5000)
          return
        }

        setImportError(null)
        onImport(parsed as LogicSpec)
      }
      reader.readAsText(file)

      // Reset input so the same file can be re-imported
      e.target.value = ''
    },
    [onImport]
  )

  const handleExport = useCallback(() => {
    const yamlContent = stringify(config, { lineWidth: 120 })
    const fileContent = `---\n${yamlContent}\n---\n`
    const blob = new Blob([fileContent], { type: 'text/yaml' })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = url
    link.download = `${config.name || 'logic'}.md`
    link.click()

    URL.revokeObjectURL(url)
  }, [config])

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.yaml,.yml"
          className="hidden"
          onChange={handleFileChange}
        />
        <Button variant="outline" size="sm" onClick={handleImportClick}>
          <Upload className="size-3.5" />
          Import
        </Button>
        <Button variant="outline" size="sm" onClick={handleExport}>
          <Download className="size-3.5" />
          Export
        </Button>
      </div>

      {importError && (
        <div className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="size-3.5 shrink-0" />
          <span>{importError}</span>
        </div>
      )}
    </div>
  )
}
