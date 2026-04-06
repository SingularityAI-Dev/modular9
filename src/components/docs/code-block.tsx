import { codeToHtml } from "shiki"
import { CopyButton } from "./copy-button"

interface CodeBlockProps {
  code: string
  language?: string
  filename?: string
}

export async function CodeBlock({
  code,
  language = "text",
  filename,
}: CodeBlockProps) {
  let html = ""
  try {
    html = await codeToHtml(code, {
      lang: language,
      theme: "vitesse-dark",
    })
  } catch {
    // Fallback for unknown languages
    html = await codeToHtml(code, {
      lang: "text",
      theme: "vitesse-dark",
    })
  }

  return (
    <div className="my-6 overflow-hidden rounded-lg border border-border bg-[oklch(0.12_0_0)]">
      {filename && (
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <span className="font-mono text-xs text-muted-foreground">
            {filename}
          </span>
          <CopyButton code={code} />
        </div>
      )}
      {!filename && (
        <div className="flex justify-end px-4 py-2">
          <CopyButton code={code} />
        </div>
      )}
      <div
        className="overflow-x-auto p-4 [&>pre]:!bg-transparent [&>pre]:!m-0 [&>pre]:!p-0"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: shiki output is trusted
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  )
}
