'use client'

import { useState, useEffect, useCallback } from 'react'
import { PanelRightClose, PanelRightOpen, Eye, FileText, AlertTriangle, Cable, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  WorkflowOutputRenderer,
  type WorkflowOutputData,
} from './workflow-output-renderer'
import { ConnectorsPanel } from './connectors-panel'
import type { PluginManifest } from '@/types/plugin'

interface LivePreviewDrawerProps {
  isOpen: boolean
  onToggle: () => void
  agentSummary?: string | null
  /** Execution output data from the shared useExecutionStream hook */
  executionOutput?: WorkflowOutputData | null
  /** Signal that a run just completed — used to auto-activate the App tab */
  runJustCompleted?: boolean
  /** Callback to add a plugin node to the canvas (used by Connectors tab) */
  onAddPlugin?: (plugin: PluginManifest) => void
  /** Phase 32: retry callback for failed nodes */
  onRetryNode?: (nodeId: string) => void
}

// Error nodes + count for the Errors tab (run-level error counts as one).
function deriveErrorState(output: WorkflowOutputData | null | undefined) {
  const errorNodes = output
    ? [...output.nodeLogs.values()].filter((l) => l.status === 'error')
    : []
  return { errorNodes, errorCount: errorNodes.length + (output?.runError ? 1 : 0) }
}

// Detect if the summary is an error message (starts with ### Error, ### Missing, etc.)
function isErrorSummaryText(summary: string | null | undefined): boolean {
  return summary != null && /^###\s*(Error|Missing|Invalid|Connection|Unexpected|Request Timed|NVIDIA)/m.test(summary)
}

type DrawerTab = 'preview' | 'code' | 'summary' | 'connectors' | 'errors'

const TAB_META: Record<DrawerTab, { title: string; label: string }> = {
  preview: { title: 'Workflow Output', label: 'Output' },
  summary: { title: 'Agent Summary', label: 'Summary' },
  errors: { title: 'Error Log', label: 'Errors' },
  code: { title: 'Code', label: 'Code' },
  connectors: { title: 'Connectors', label: 'Connectors' },
}

function DrawerHeader({ activeTab, isErrorSummary }: { activeTab: DrawerTab; isErrorSummary: boolean }) {
  const icon =
    activeTab === 'connectors' ? <Cable className="w-4 h-4" />
    : activeTab === 'summary' ? (isErrorSummary ? <AlertTriangle className="w-4 h-4 text-amber-400" /> : <FileText className="w-4 h-4" />)
    : activeTab === 'errors' ? <AlertTriangle className="w-4 h-4 text-red-400" />
    : <Eye className="w-4 h-4" />
  return (
    <div className="flex items-center justify-between p-4 border-b">
      <h2 className="font-semibold text-sm flex items-center gap-2">
        {icon}
        {TAB_META[activeTab].title}
      </h2>
    </div>
  )
}

function DrawerTabBar({
  activeTab,
  onSelect,
  errorCount,
}: {
  activeTab: DrawerTab
  onSelect: (tab: DrawerTab) => void
  errorCount: number
}) {
  const tabs: DrawerTab[] = ['preview', 'summary', 'errors', 'code', 'connectors']
  return (
    <div className="flex border-b px-2 gap-1">
      {tabs.map((tab) => {
        const isActive = activeTab === tab
        const isErrors = tab === 'errors'
        return (
          <button
            key={tab}
            onClick={() => onSelect(tab)}
            className={`py-2.5 px-1.5 text-xs font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${isErrors ? 'flex items-center gap-1 ' : ''}${
              isActive
                ? isErrors ? 'border-red-500 text-red-400' : 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {TAB_META[tab].label}
            {isErrors && errorCount > 0 && (
              <span className="rounded-full bg-red-500/20 text-red-400 text-[10px] px-1.5 py-0.5 leading-none">
                {errorCount}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function SummaryTab({ agentSummary }: { agentSummary: string | null }) {
  return (
    <div className="prose prose-invert prose-sm max-w-none">
      {agentSummary ? (
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({node, ...props}) => <h1 className="text-lg font-bold mt-4 mb-2" {...props} />,
            h2: ({node, ...props}) => <h2 className="text-base font-bold mt-4 mb-2" {...props} />,
            h3: ({node, ...props}) => <h3 className="text-sm font-bold mt-3 mb-1" {...props} />,
            p: ({node, ...props}) => <p className="text-xs leading-relaxed mb-3 text-muted-foreground" {...props} />,
            ul: ({node, ...props}) => <ul className="list-disc list-inside mb-3 text-xs" {...props} />,
            li: ({node, ...props}) => <li className="mb-1 text-muted-foreground" {...props} />,
            code: ({node, ...props}) => <code className="bg-muted px-1 py-0.5 rounded text-[10px]" {...props} />,
            pre: ({node, ...props}) => <pre className="bg-muted/50 rounded-md p-3 overflow-x-auto text-[11px] mb-3" {...props} />,
            strong: ({node, ...props}) => <strong className="font-semibold text-foreground" {...props} />,
            a: ({node, ...props}) => <a className="text-primary underline hover:text-primary/80" target="_blank" rel="noopener noreferrer" {...props} />,
          }}
        >
          {agentSummary}
        </ReactMarkdown>
      ) : (
        <div className="flex flex-col items-center justify-center h-full text-muted-foreground pt-20">
          <FileText className="w-8 h-8 opacity-20 mb-2" />
          <p className="text-sm">No agent summary available</p>
        </div>
      )}
    </div>
  )
}

function ErrorsTab({
  errorCount,
  runError,
  errorNodes,
}: {
  errorCount: number
  runError: string | null
  errorNodes: Array<{ nodeId: string; nodeName: string; error: string | null }>
}) {
  if (errorCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground pt-20">
        <CheckCircle2 className="w-8 h-8 opacity-20 mb-2" />
        <p className="text-sm">No errors</p>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {runError && (
        <div className="rounded border border-red-800/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
          <p className="font-semibold mb-1">Run Error</p>
          <p>{runError}</p>
        </div>
      )}
      {errorNodes.map((log) => (
        <div key={log.nodeId} className="rounded border border-red-800/40 bg-red-950/30 px-3 py-2 text-xs">
          <p className="font-semibold text-red-300 mb-1">{log.nodeName}</p>
          <p className="text-red-400/80">{log.error}</p>
        </div>
      ))}
    </div>
  )
}

export function LivePreviewDrawer({
  isOpen,
  onToggle,
  agentSummary,
  executionOutput,
  runJustCompleted,
  onAddPlugin,
  onRetryNode,
}: LivePreviewDrawerProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'code' | 'summary' | 'connectors' | 'errors'>('preview')
  const [clearedOutput, setClearedOutput] = useState(false)

  // Switch to summary tab when a new agent summary arrives
  useEffect(() => {
    if (agentSummary) {
      setActiveTab('summary')
    }
  }, [agentSummary])

  // Auto-activate appropriate tab when a run completes
  useEffect(() => {
    if (runJustCompleted && executionOutput && executionOutput.nodeIds.length > 0) {
      const hasErrors =
        [...executionOutput.nodeLogs.values()].some((l) => l.status === 'error') ||
        !!executionOutput.runError
      setActiveTab(hasErrors ? 'errors' : 'preview')
      setClearedOutput(false)
    }
  }, [runJustCompleted, executionOutput])

  const handleClear = useCallback(() => {
    setClearedOutput(true)
  }, [])

  // Effective output — null if user cleared
  const effectiveOutput = clearedOutput ? null : executionOutput

  const isErrorSummary = isErrorSummaryText(agentSummary)

  const { errorNodes, errorCount } = deriveErrorState(effectiveOutput)

  return (
    <>
      {/* Toggle Button */}
      <div className="absolute top-4 right-4 z-[100]">
        <Button
          variant="secondary"
          size="icon"
          onClick={onToggle}
          className="shadow-md bg-background/90 backdrop-blur hover:bg-background/100"
        >
          {isOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </Button>
      </div>

      {/* Drawer */}
      <div
        className={`absolute top-0 right-0 h-full w-[320px] bg-background/95 backdrop-blur-xl border-l z-50 flex flex-col transition-transform duration-300 ease-in-out shadow-2xl ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <DrawerHeader activeTab={activeTab} isErrorSummary={isErrorSummary} />

        <DrawerTabBar activeTab={activeTab} onSelect={setActiveTab} errorCount={errorCount} />

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-4 flex flex-col min-h-0">
          {activeTab === 'preview' && (
            <WorkflowOutputRenderer
              data={effectiveOutput ?? null}
              onClear={handleClear}
              onRetryNode={onRetryNode}
            />
          )}

          {activeTab === 'summary' && <SummaryTab agentSummary={agentSummary ?? null} />}

          {activeTab === 'errors' && (
            <ErrorsTab errorCount={errorCount} runError={effectiveOutput?.runError ?? null} errorNodes={errorNodes} />
          )}

          {activeTab === 'code' && (
            <div className="w-full h-full border rounded-lg bg-muted/30 p-4 font-mono text-xs overflow-auto text-muted-foreground">
              <pre>
                {`{
  "status": "idle",
  "components": []
}`}
              </pre>
            </div>
          )}

          {activeTab === 'connectors' && (
            <div className="-mx-4 -mt-4 flex-1 min-h-0 overflow-hidden">
              <ConnectorsPanel onAddPlugin={onAddPlugin} />
            </div>
          )}
        </div>
      </div>
    </>
  )
}
