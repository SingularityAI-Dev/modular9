'use client'
import { useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Upload, Link2, Loader2 } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

interface Props {
  kbId: string
}

const ACCEPT_MIME =
  '.pdf,.docx,.md,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain'
const MAX_BYTES = 4 * 1024 * 1024 // matches Phase 27 D-09 server-side cap

export function KbUploadTabs({ kbId }: Props) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  const [submittingUrl, setSubmittingUrl] = useState(false)
  const [urlError, setUrlError] = useState<string | null>(null)

  const uploadOne = useCallback(
    async (file: File): Promise<void> => {
      if (file.size > MAX_BYTES) {
        throw new Error(`"${file.name}" exceeds 4MB upload limit`)
      }
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(`/api/knowledge-bases/${kbId}/documents`, {
        method: 'POST',
        body: fd,
        credentials: 'same-origin',
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
      }
    },
    [kbId],
  )

  const uploadAll = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      setUploading(true)
      setUploadError(null)
      setProgress({ done: 0, total: files.length })
      try {
        // D-23: sequential upload for v1.5 simplicity
        for (let i = 0; i < files.length; i++) {
          await uploadOne(files[i])
          setProgress({ done: i + 1, total: files.length })
        }
        router.refresh()
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Upload failed')
      } finally {
        setUploading(false)
        setProgress(null)
      }
    },
    [router, uploadOne],
  )

  const onFilePick = useCallback(
    (ev: React.ChangeEvent<HTMLInputElement>) => {
      const list = ev.target.files
      if (!list) return
      const arr = Array.from(list)
      if (inputRef.current) inputRef.current.value = '' // allow re-pick same file
      void uploadAll(arr)
    },
    [uploadAll],
  )

  const onDrop = useCallback(
    (ev: React.DragEvent<HTMLDivElement>) => {
      ev.preventDefault()
      setDragOver(false)
      const arr = Array.from(ev.dataTransfer.files)
      void uploadAll(arr)
    },
    [uploadAll],
  )

  const onSubmitUrl = useCallback(
    async (ev: React.FormEvent) => {
      ev.preventDefault()
      const trimmed = url.trim()
      if (!trimmed) return
      setSubmittingUrl(true)
      setUrlError(null)
      try {
        const res = await fetch(`/api/knowledge-bases/${kbId}/documents/url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // T-28-05-SSRF: URL is only forwarded to the server — never fetched client-side
          body: JSON.stringify({ url: trimmed }),
          credentials: 'same-origin',
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
          throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
        }
        setUrl('')
        router.refresh()
      } catch (err) {
        setUrlError(err instanceof Error ? err.message : 'URL ingest failed')
      } finally {
        setSubmittingUrl(false)
      }
    },
    [kbId, router, url],
  )

  return (
    <Tabs defaultValue="upload" className="w-full">
      <TabsList>
        <TabsTrigger value="upload">
          <Upload className="h-4 w-4 mr-2" />
          Upload Files
        </TabsTrigger>
        <TabsTrigger value="url">
          <Link2 className="h-4 w-4 mr-2" />
          Add URL
        </TabsTrigger>
      </TabsList>

      <TabsContent value="upload">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
            dragOver ? 'border-foreground bg-muted' : 'border-border'
          }`}
        >
          <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
          <p className="text-sm text-foreground">Drag and drop files here, or</p>
          <Button
            variant="link"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="px-1"
          >
            browse
          </Button>
          <p className="text-xs text-muted-foreground mt-2">PDF, DOCX, MD, TXT · up to 4MB per file</p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT_MIME}
            hidden
            onChange={onFilePick}
          />
          {progress && (
            <p className="text-xs text-muted-foreground mt-3 flex items-center justify-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              Uploading {progress.done} of {progress.total}…
            </p>
          )}
          {uploadError && <p className="text-xs text-destructive mt-3">{uploadError}</p>}
        </div>
      </TabsContent>

      <TabsContent value="url">
        <form onSubmit={onSubmitUrl} className="space-y-3">
          <div>
            <Label htmlFor="kb-url">URL</Label>
            <Input
              id="kb-url"
              type="url"
              placeholder="https://example.com/article"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
              disabled={submittingUrl}
            />
          </div>
          <Button type="submit" disabled={submittingUrl || !url.trim()}>
            {submittingUrl ? 'Fetching…' : 'Ingest URL'}
          </Button>
          {urlError && <p className="text-xs text-destructive">{urlError}</p>}
        </form>
      </TabsContent>
    </Tabs>
  )
}
