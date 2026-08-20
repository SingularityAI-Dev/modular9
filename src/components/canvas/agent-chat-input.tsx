'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Send, Sparkles, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { chatWithAgent, type AgentResponse } from '@/actions/agent'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import { DEFAULT_ADVANCED_SETTINGS } from '@/lib/canvas/advanced-settings-defaults'
import { canonicalNodeType, repairEdgeHandles } from '@/lib/composer/repair-trigger'
import { getErrorMessage } from '@/lib/error-message'

export function AgentChatInput({
  sidebarOpen = false,
  previewOpen = false,
  onResponse,
  pendingPrompt,
  onPendingConsumed,
}: {
  sidebarOpen?: boolean
  previewOpen?: boolean
  onResponse?: (response: AgentResponse) => void
  /** Prompt from Composer view — auto-submitted on mount */
  pendingPrompt?: string | null
  /** Called once the pending prompt is consumed, so the parent can null it out (prevents re-fire on remount) */
  onPendingConsumed?: () => void
}) {
  const [prompt, setPrompt] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [lastResponse, setLastResponse] = useState<AgentResponse | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const lastSubmittedPrompt = useRef<string | null>(null)

  const { nodes, edges, applyExternalGraph } = useCanvasStore(
    useShallow((s) => ({
      nodes: s.nodes,
      edges: s.edges,
      applyExternalGraph: s.applyExternalGraph,
    }))
  )

  /** Strip non-essential fields before sending canvas state to the server action */
  const compressedNodes = useCallback(() => {
    return nodes.map((n) => {
      const d = n.data as Record<string, unknown>
      const cc = d.connectorConfig as Record<string, unknown> | undefined
      return {
        id: n.id,
        type: n.type as string,
        position: n.position,
        data: {
          pluginId: (d.pluginId as string) ?? null,
          pluginName: (d.pluginName as string) ?? null,
          pluginColor: (d.pluginColor as string) ?? '#6366f1',
          pluginIcon: (d.pluginIcon as string) ?? 'box',
          selectedSkill: (d.selectedSkill as string) ?? null,
          activeCustomSkills: (Array.isArray(d.activeCustomSkills) ? d.activeCustomSkills : []) as string[],
          ...(cc ? { connectorConfig: { action: cc.action as string } } : {}),
        },
      }
    })
  }, [nodes])

  const compressedEdges = useCallback(() => {
    return edges.map((e) => {
      const d = e.data as Record<string, unknown> | undefined
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        data: {
          filterInstruction: (d?.filterInstruction as string) ?? null,
        },
      }
    })
  }, [edges])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`
    }
  }, [prompt])

  const handleSubmit = async (overridePrompt?: string) => {
    const userPrompt = (overridePrompt ?? prompt).trim()
    if (!userPrompt || isLoading) return

    setPrompt('')
    setIsLoading(true)
    setLastResponse(null)

    try {
      const response = await chatWithAgent(userPrompt, compressedNodes(), compressedEdges())

      // 1. DEEP SANITIZATION: Prevent any property-access crashes
      if (response.changes) {
        const sanitizedNodes = (response.changes.nodes || []).map((node, index) => {
          // Coerce unknown node types (e.g. "connector") to a registered type so
          // they render as real nodes, not bare default ghost bars. Mirrors the
          // server repair pass — defense-in-depth if a graph reaches here unnormalized.
          const nodeType = canonicalNodeType(node.type)
          const baseNode = {
            ...node,
            type: nodeType,
            position: node.position && typeof node.position.x === 'number'
              ? node.position
              : { x: (index % 3) * 350 + 100, y: Math.floor(index / 3) * 250 + 100 },
          }

          // Force valid data structure for specialist nodes (connectors included)
          if (nodeType === 'specialist') {
            return {
              ...baseNode,
              data: {
                pluginId: null,
                pluginName: 'New Specialist',
                pluginColor: '#6366f1',
                pluginIcon: 'box',
                skills: [],
                selectedSkill: null,
                selectedModel: null,
                activeCustomSkills: [],
                status: 'idle',
                customPayload: null,
                advancedSettings: DEFAULT_ADVANCED_SETTINGS,
                ...node.data
              }
            }
          }

          return { ...baseNode, data: node.data || {} }
        })

        // Drop edges with a missing endpoint AND repair handle ids to the ones
        // the target/source node actually exposes — a handle that doesn't exist
        // on the node is what produces React Flow's "couldn't create edge" spam.
        const typeById = new Map(sanitizedNodes.map(n => [n.id, n.type as string]))
        const sanitizedEdges = repairEdgeHandles(response.changes.edges || [], typeById)

        // applyExternalGraph (not setNodes/setEdges) so the refined graph marks
        // the workflow dirty: otherwise Save stays disabled and Run executes
        // the stale persisted definition.
        applyExternalGraph(sanitizedNodes, sanitizedEdges)
      }

      setTimeout(() => {
        setLastResponse(response)
        onResponse?.(response)
      }, 100)

    } catch (err) {
      console.error('Agent chat failed:', err)
      const rawMsg = getErrorMessage(err) || 'Unknown error'
      // Next.js production replaces server errors with generic message — detect and improve
      const isServerComponentError = rawMsg.includes('Server Component') || rawMsg.includes('An error occurred')
      const userMessage = isServerComponentError
        ? 'Could not reach the AI service. Check your API key in Settings.'
        : rawMsg
      const errorResponse = {
        message: userMessage,
        summary: isServerComponentError
          ? '### Connection Error\nThe server could not complete the AI request.\n\nThis usually means your **NVIDIA NIM API key** is missing or invalid.\n\nGo to **Settings → API Keys** to add or update your key.\n\nGet a free key at [build.nvidia.com](https://build.nvidia.com).'
          : `### Error\n${rawMsg}\n\nIf this keeps happening, verify your API key in **Settings → API Keys**.`
      }
      setLastResponse(errorResponse)
      onResponse?.(errorResponse)
    } finally {
      setIsLoading(false)
    }
  }

  // Auto-submit pending prompt from Composer view.
  // Fire immediately on mount — no artificial delay. Guard double-fire by the
  // prompt VALUE, not a boolean ref: a boolean resets on remount and the old
  // blind 600ms setTimeout was cleared by any remount inside its window, both of
  // which silently dropped the submit so no server call ever happened. After
  // consuming, ask the parent to null pendingPrompt so a later remount sees null.
  useEffect(() => {
    if (pendingPrompt && lastSubmittedPrompt.current !== pendingPrompt) {
      lastSubmittedPrompt.current = pendingPrompt
      void handleSubmit(pendingPrompt)
      onPendingConsumed?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  // Auto-dismiss response bubble after 3 seconds
  useEffect(() => {
    if (!lastResponse) return
    const timer = setTimeout(() => setLastResponse(null), 3000)
    return () => clearTimeout(timer)
  }, [lastResponse])

  return (
    <div 
      className="absolute bottom-6 flex flex-col items-center gap-4 z-[100] pointer-events-none transition-all duration-300 ease-in-out"
      style={{
        left: sidebarOpen ? '272px' : '0',
        right: previewOpen ? '336px' : '0'
      }}
    >
      {/* Response Bubble */}
      {lastResponse && (
        <div className="w-full max-w-2xl px-4 animate-in fade-in slide-in-from-bottom-2">
          <div className="bg-background/95 backdrop-blur-md border border-border/50 rounded-2xl p-4 shadow-2xl pointer-events-auto relative">
            <button 
              onClick={() => setLastResponse(null)}
              className="absolute top-2 right-2 p-1 hover:bg-muted rounded-full transition-colors"
            >
              <X className="w-3 h-3 text-muted-foreground" />
            </button>
            <div className="flex gap-3">
              <div className="shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
              <p className="text-sm leading-relaxed text-foreground">
                {lastResponse.message}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Input Field */}
      <div className="w-full max-w-2xl px-4">
        <div className="relative flex items-end gap-2 bg-background/90 backdrop-blur-md border border-border/50 rounded-2xl p-2 shadow-2xl ring-1 ring-black/5 pointer-events-auto transition-all focus-within:ring-primary/20 focus-within:border-primary/50">
          <div className="flex items-center justify-center shrink-0 w-10 h-10 pb-1">
            {isLoading ? (
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            ) : (
              <Sparkles className="w-5 h-5 text-primary" />
            )}
          </div>
          <div className="flex-1 py-2">
            <textarea
              ref={textareaRef}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isLoading ? "AI is thinking..." : "Ask AI to modify the workflow..."}
              disabled={isLoading}
              className="w-full resize-none bg-transparent border-0 focus:outline-none focus:ring-0 text-sm sm:text-base placeholder:text-muted-foreground m-0 p-0 block max-h-[200px]"
              rows={1}
              style={{ minHeight: '24px' }}
            />
          </div>
          <div className="flex items-center pb-1 pr-1 shrink-0">
            <Button 
              size="icon" 
              className="rounded-xl h-9 w-9 transition-all hover:scale-105 active:scale-95" 
              disabled={!prompt.trim() || isLoading}
              onClick={() => handleSubmit()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
