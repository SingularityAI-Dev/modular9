// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axeCore from 'axe-core'
import { LogicBadge } from './logic-badge'

// axe-core used directly: vitest-axe@0.1.0's extend-expect.js is a no-op
// (empty file, doesn't register toHaveNoViolations). Using axe-core directly
// is the cleaner path — no shim layer, same assertion confidence.

const summary = (over: Partial<Parameters<typeof LogicBadge>[0]> = {}) => ({
  hasLogic: false,
  strategy: null as string | null,
  contractCount: 0,
  gateCount: 0,
  executionState: 'idle' as const,
  failedGateName: null as string | null,
  onClick: vi.fn(),
  ...over,
})

describe('LogicBadge', () => {
  it('renders the "none" state when hasLogic is false', () => {
    render(<LogicBadge {...summary()} />)
    const btn = screen.getByRole('button', { name: /no logic configured/i })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('aria-label', expect.stringMatching(/no logic/i))
  })

  it('renders the "enabled" state with strategy + counts', () => {
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'cot', contractCount: 2, gateCount: 1 })} />)
    const btn = screen.getByRole('button')
    expect(btn.getAttribute('aria-label')).toMatch(/cot/)
    expect(btn.getAttribute('aria-label')).toMatch(/2 contracts/)
    expect(btn.getAttribute('aria-label')).toMatch(/1 gate/)
  })

  it('renders the "running" state with aria-live=polite on the status wrapper', () => {
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'react', executionState: 'running' })} />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    // Button still queryable, no aria-live on it
    const btn = screen.getByRole('button')
    expect(btn).not.toHaveAttribute('aria-live')
    expect(btn.getAttribute('aria-label')).toMatch(/logic active/i)
  })

  it('renders the "failed" state with the failed gate name', () => {
    render(
      <LogicBadge
        {...summary({ hasLogic: true, strategy: 'react', executionState: 'failed', failedGateName: 'confidence-threshold' })}
      />,
    )
    expect(screen.getByRole('button').getAttribute('aria-label')).toMatch(/confidence-threshold/)
  })

  it('Enter key activates the click handler', async () => {
    const onClick = vi.fn()
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'cot', onClick })} />)
    const btn = screen.getByRole('button')
    btn.focus()
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('Space key activates the click handler', async () => {
    const onClick = vi.fn()
    render(<LogicBadge {...summary({ hasLogic: true, onClick })} />)
    const btn = screen.getByRole('button')
    btn.focus()
    await userEvent.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('has no axe-detected a11y violations in any state', async () => {
    const states: Array<Partial<Parameters<typeof LogicBadge>[0]>> = [
      {},
      { hasLogic: true, strategy: 'cot' },
      { hasLogic: true, strategy: 'react', executionState: 'running' },
      { hasLogic: true, strategy: 'react', executionState: 'failed', failedGateName: 'g1' },
    ]
    for (const over of states) {
      const { container, unmount } = render(<LogicBadge {...summary(over)} />)
      document.body.appendChild(container)
      const result = await axeCore.run(container)
      expect(result.violations).toEqual([])
      document.body.removeChild(container)
      unmount()
    }
  })
})
