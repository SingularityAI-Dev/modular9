'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  type Node,
  type Edge,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Send, Sparkles, Loader2, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/shell/site-footer'
import { COMPOSER_EXAMPLES } from '@/lib/composer/constants'
import { chatWithDemoAgent } from '@/actions/demo-agent'
import { TriggerNode } from '@/components/canvas/nodes/trigger-node'
import { SpecialistNode } from '@/components/canvas/nodes/specialist-node'
import { DEFAULT_ADVANCED_SETTINGS } from '@/lib/canvas/advanced-settings-defaults'

/* ─── React Flow config (module-scope) ─────────────────────── */

const nodeTypes = { specialist: SpecialistNode, trigger: TriggerNode }

// Defensive normalisation of model-emitted graph data: grid-fallback
// positions, full specialist data defaults, and edges restricted to nodes
// that actually exist.
function sanitizeDemoNodes(rawNodes: Node[]): Node[] {
  return rawNodes.map((node, index) => {
    const baseNode = {
      ...node,
      position:
        node.position && typeof node.position.x === 'number'
          ? node.position
          : { x: (index % 3) * 350 + 100, y: Math.floor(index / 3) * 250 + 100 },
    }
    if (node.type === 'specialist') {
      return {
        ...baseNode,
        data: {
          pluginId: null,
          pluginName: 'Specialist',
          pluginColor: '#6366f1',
          pluginIcon: 'box',
          skills: [],
          selectedSkill: null,
          selectedModel: null,
          status: 'idle',
          customPayload: null,
          advancedSettings: DEFAULT_ADVANCED_SETTINGS,
          ...node.data,
        },
      }
    }
    return { ...baseNode, data: node.data || {} }
  })
}

function sanitizeDemoEdges(rawNodes: Node[], rawEdges: Edge[] | undefined): Edge[] {
  const validNodeIds = new Set(rawNodes.map((n) => n.id))
  return (rawEdges || [])
    .filter((e) => validNodeIds.has(e.source) && validNodeIds.has(e.target))
    .map((e) => ({ ...e, type: 'smoothstep', animated: false }))
}

// Hero + example chips shown until the first build starts.
function DemoHero({ onExample }: { onExample: (prompt: string) => void }) {
  return (
    <>
      <section className="text-center pt-12 pb-8">
        <div className="inline-flex items-center gap-2 bg-purple-500/10 border border-purple-500/20 rounded-full px-3 py-1 mb-6">
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          <span className="text-xs font-medium text-purple-300">Live Demo — No login required</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3">
          Build AI workflows in plain English
        </h1>
        <p className="text-muted-foreground max-w-lg mx-auto mb-8">
          Describe what you need. Watch the AI architect design and connect your workflow in seconds.
        </p>
      </section>
      <div className="flex flex-wrap justify-center gap-2 mb-8">
        {COMPOSER_EXAMPLES.map((ex) => (
          <button
            key={ex}
            onClick={() => onExample(ex)}
            className="text-xs px-3 py-1.5 rounded-full border border-white/10 text-muted-foreground hover:text-foreground hover:border-white/20 hover:bg-white/5 transition-colors text-left max-w-xs truncate"
          >
            {ex}
          </button>
        ))}
      </div>
    </>
  )
}

// Error + rate-limit banners above the canvas.
function DemoBanners({
  errorMessage,
  rateLimited,
  agentMessage,
}: {
  errorMessage: string | null
  rateLimited: boolean
  agentMessage: string | null
}) {
  return (
    <>
      {errorMessage && (
        <div className="max-w-2xl mx-auto mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-300 text-center">
          {errorMessage}
        </div>
      )}
      {rateLimited && (
        <div className="max-w-2xl mx-auto mb-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-center">
          <p className="text-sm text-amber-300 mb-2">{agentMessage}</p>
          <Link href="/register">
            <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white">
              Sign Up Free
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </Link>
        </div>
      )}
    </>
  )
}

/* ─── Component ────────────────────────────────────────────── */

export default function DemoPage() {
  const [prompt, setPrompt] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [agentMessage, setAgentMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [rateLimited, setRateLimited] = useState(false)
  const [buildComplete, setBuildComplete] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 150)}px`
    }
  }, [prompt])

  const handleSubmit = useCallback(async (overridePrompt?: string) => {
    const userPrompt = (overridePrompt ?? prompt).trim()
    if (!userPrompt || isLoading) return

    if (overridePrompt) setPrompt(overridePrompt)
    setIsLoading(true)
    setErrorMessage(null)
    setAgentMessage(null)
    setBuildComplete(false)
    setNodes([])
    setEdges([])

    try {
      const response = await chatWithDemoAgent(userPrompt)

      if ('rateLimited' in response && response.rateLimited) {
        setRateLimited(true)
        setAgentMessage(response.message)
        return
      }

      if (response.changes?.nodes?.length) {
        setNodes(sanitizeDemoNodes(response.changes.nodes))
        setEdges(sanitizeDemoEdges(response.changes.nodes, response.changes.edges))
        setBuildComplete(true)
      }

      setAgentMessage(response.message)
    } catch (err) {
      console.error('[Demo] Agent call failed:', err)
      setErrorMessage('Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }, [prompt, isLoading])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const hasCanvas = nodes.length > 0

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      {/* ── Nav ─────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/5">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          Modular9
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/pricing"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Pricing
          </Link>
          <Link href="/login">
            <Button size="sm" variant="ghost">
              Sign In
            </Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col max-w-5xl mx-auto w-full px-6 py-8">
        {!hasCanvas && !isLoading && <DemoHero onExample={handleSubmit} />}

        {/* ── Input ─────────────────────────────────────────── */}
        <div className="w-full max-w-2xl mx-auto mb-6">
          <div className="relative flex items-end gap-2 bg-[#111] border border-white/10 rounded-2xl p-2 shadow-xl transition-all focus-within:border-purple-500/50">
            <div className="flex items-center justify-center shrink-0 w-10 h-10 pb-1">
              {isLoading ? (
                <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
              ) : (
                <Sparkles className="w-5 h-5 text-purple-400" />
              )}
            </div>
            <div className="flex-1 py-2">
              <textarea
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isLoading
                    ? 'Building your workflow...'
                    : 'Describe a workflow in plain English...'
                }
                disabled={isLoading}
                className="w-full resize-none bg-transparent border-0 focus:outline-none focus:ring-0 text-sm placeholder:text-neutral-500 m-0 p-0 block max-h-[150px]"
                rows={1}
                style={{ minHeight: '24px' }}
              />
            </div>
            <div className="flex items-center pb-1 pr-1 shrink-0">
              <Button
                size="icon"
                className="rounded-xl h-9 w-9 bg-purple-600 hover:bg-purple-700 transition-all hover:scale-105 active:scale-95"
                disabled={!prompt.trim() || isLoading}
                onClick={() => handleSubmit()}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Loading indicator */}
          {isLoading && (
            <div className="flex items-center justify-center gap-2 mt-4 text-sm text-muted-foreground animate-pulse">
              <Loader2 className="w-4 h-4 animate-spin" />
              Building your workflow...
            </div>
          )}
        </div>

        <DemoBanners errorMessage={errorMessage} rateLimited={rateLimited} agentMessage={agentMessage} />

        {/* ── Canvas ────────────────────────────────────────── */}
        {(hasCanvas || isLoading) && (
          <div className="relative flex-1 min-h-[400px] rounded-2xl border border-white/10 overflow-hidden bg-[#0d0d0d]">
            {hasCanvas && (
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={false}
                panOnDrag
                zoomOnScroll
                snapToGrid
                snapGrid={[16, 16]}
                defaultEdgeOptions={{ type: 'smoothstep', animated: false }}
                colorMode="dark"
                fitView
                fitViewOptions={{ maxZoom: 0.8, padding: 0.3 }}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#334155" />
                <Controls showInteractive={false} />
              </ReactFlow>
            )}

            {/* CTA overlay after build */}
            {buildComplete && !rateLimited && (
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/90 to-transparent pt-12 pb-5 px-6 flex flex-col items-center z-10">
                <p className="text-sm text-muted-foreground mb-3">
                  This is a preview. Sign up to run, edit, and save your workflows.
                </p>
                <Link href="/register">
                  <Button className="bg-purple-600 hover:bg-purple-700 text-white">
                    Sign up free to run this workflow
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}

        {/* ── Agent Message ─────────────────────────────────── */}
        {agentMessage && !rateLimited && (
          <div className="max-w-2xl mx-auto mt-4 p-3 rounded-xl bg-[#111] border border-white/10 text-sm text-muted-foreground">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" />
              <span>{agentMessage}</span>
            </div>
          </div>
        )}

        {/* ── Try Again after build ─────────────────────────── */}
        {buildComplete && (
          <div className="text-center mt-4">
            <button
              onClick={() => {
                setNodes([])
                setEdges([])
                setBuildComplete(false)
                setAgentMessage(null)
                setPrompt('')
              }}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4"
            >
              Try another prompt
            </button>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
