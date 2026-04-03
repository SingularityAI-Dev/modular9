'use client'

import { Sparkles, Check, X, GitBranch, RotateCcw, AlertTriangle, ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TraceData } from '@/hooks/use-execution-stream'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TraceInspectorProps {
  trace: TraceData
}

// ---------------------------------------------------------------------------
// Helper: confidence badge
// ---------------------------------------------------------------------------

function ConfidenceBadge({ score }: { score: number }) {
  const color =
    score >= 0.8
      ? 'bg-green-500/20 text-green-300'
      : score >= 0.5
        ? 'bg-yellow-500/20 text-yellow-300'
        : 'bg-red-500/20 text-red-300'

  return (
    <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', color)}>
      {Math.round(score * 100)}%
    </span>
  )
}

// ---------------------------------------------------------------------------
// Helper: gate action badge
// ---------------------------------------------------------------------------

function ActionBadge({ action }: { action: string }) {
  const colorMap: Record<string, string> = {
    retry: 'bg-yellow-500/20 text-yellow-300',
    escalate: 'bg-red-500/20 text-red-300',
    fallback: 'bg-orange-500/20 text-orange-300',
  }
  const color = colorMap[action] ?? 'bg-muted text-muted-foreground'
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium capitalize', color)}>
      {action}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * TraceInspector
 *
 * Renders the full reasoning trace for a single node inside the ExecutionCard's
 * expanded body. Shows step-by-step breakdown with strategy badges, confidence
 * scores, branch decisions (selected + alternatives), and quality gate results.
 */
export function TraceInspector({ trace }: TraceInspectorProps) {
  return (
    <div className="space-y-2">
      {/* Section header */}
      <div className="flex items-center gap-1.5">
        <Sparkles className="size-3 text-muted-foreground shrink-0" />
        <span className="text-xs font-semibold text-muted-foreground">Reasoning Trace</span>
        <span className="ml-auto text-[10px] text-muted-foreground">
          {trace.durationMs}ms
        </span>
      </div>

      {/* Steps */}
      <div className="space-y-2">
        {trace.steps.map((step, stepIdx) => (
          <div
            key={stepIdx}
            className="rounded border border-border bg-muted/30 px-2.5 py-2 space-y-1.5"
          >
            {/* Step header row */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* DAG level badge */}
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono font-medium text-muted-foreground">
                L{step.dagLevel}
              </span>

              {/* Step name */}
              <span className="text-xs font-medium text-foreground">{step.stepName}</span>

              {/* Strategy badge */}
              {step.strategy && (
                <span className="rounded bg-blue-500/20 text-blue-300 px-1.5 py-0.5 text-[10px] font-medium">
                  {step.strategy}
                </span>
              )}

              {/* Confidence score */}
              {step.confidenceScore !== null && (
                <ConfidenceBadge score={step.confidenceScore} />
              )}

              {/* Scaffold badge */}
              {step.scaffoldInjected && (
                <span className="rounded bg-blue-500/20 text-blue-300 px-1.5 py-0.5 text-[10px] font-medium">
                  Scaffold
                </span>
              )}

              {/* Retry attempts */}
              {step.retryAttempts > 1 && (
                <span className="flex items-center gap-0.5 rounded bg-yellow-500/20 text-yellow-300 px-1.5 py-0.5 text-[10px] font-medium">
                  <RotateCcw className="size-2.5" />
                  Attempt {step.retryAttempts}
                </span>
              )}
            </div>

            {/* Branch decisions */}
            {step.branchDecisions.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                  <GitBranch className="size-2.5" />
                  Branch Decisions
                </div>
                {step.branchDecisions.map((bd, bdIdx) => (
                  <div key={bdIdx} className="rounded bg-muted/50 px-2 py-1.5 space-y-1">
                    {/* Condition */}
                    <p className="text-[10px] font-mono text-muted-foreground break-words">
                      {bd.condition}
                    </p>
                    {/* Selected branch */}
                    <div className="flex items-center gap-1">
                      <Check className="size-3 text-green-400 shrink-0" />
                      <span className="text-xs text-green-300 font-medium">{bd.selectedBranch}</span>
                    </div>
                    {/* Alternative branches */}
                    {bd.alternativeBranches.length > 0 && (
                      <div className="space-y-0.5 pl-4">
                        {bd.alternativeBranches.map((alt, altIdx) => (
                          <div key={altIdx} className="flex items-center gap-1">
                            <ArrowUpRight className="size-2.5 text-muted-foreground shrink-0" />
                            <span className="text-[10px] text-muted-foreground">{alt}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Reason */}
                    {bd.reason && (
                      <p className="text-[10px] text-muted-foreground italic">{bd.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Gate results */}
            {step.gateResults.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                  <AlertTriangle className="size-2.5" />
                  Quality Gates
                </div>
                {step.gateResults.map((gate, gateIdx) => (
                  <div key={gateIdx} className="rounded bg-muted/50 px-2 py-1.5 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Pass/fail icon */}
                      {gate.passed ? (
                        <Check className="size-3 text-green-400 shrink-0" />
                      ) : (
                        <X className="size-3 text-red-400 shrink-0" />
                      )}

                      {/* Gate name */}
                      <span className="text-xs font-medium text-foreground">{gate.gateName}</span>

                      {/* Pass/fail badge */}
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-medium',
                          gate.passed
                            ? 'bg-green-500/20 text-green-300'
                            : 'bg-red-500/20 text-red-300'
                        )}
                      >
                        {gate.passed ? 'Passed' : 'Failed'}
                      </span>

                      {/* Action taken (only when failed) */}
                      {!gate.passed && gate.actionTaken && (
                        <ActionBadge action={gate.actionTaken} />
                      )}

                      {/* Attempt number */}
                      {gate.attemptNumber > 1 && (
                        <span className="text-[10px] text-muted-foreground">
                          #{gate.attemptNumber}
                        </span>
                      )}
                    </div>

                    {/* Failure message */}
                    {gate.failureMessage && (
                      <p className="text-[10px] text-muted-foreground pl-5 break-words">
                        {gate.failureMessage}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
