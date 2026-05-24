// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoadExampleDropdown } from './load-example-dropdown'

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

describe('LoadExampleDropdown', () => {
  let logSpy: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    logSpy.mockRestore()
  })

  it('selecting an example calls onApply and emits telemetry', async () => {
    const onApply = vi.fn()
    render(
      <LoadExampleDropdown
        nodeId="n1"
        userId="u1"
        currentSpec={null}
        onApply={onApply}
      />,
    )
    const select = screen.getByRole('combobox')
    await userEvent.selectOptions(select, 'classifier')
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1))
    const spec = onApply.mock.calls[0]![0]
    expect(spec.reasoning?.strategy).toBe('cot')
    const events = logSpy.mock.calls.map((c) => JSON.parse(c[0] as string))
    expect(events.some((e) => e.event === 'logic.example.loaded' && e.exampleId === 'classifier')).toBe(true)
  })

  it('when currentSpec is non-null, shows a confirm prompt before applying', async () => {
    const onApply = vi.fn()
    const currentSpec = {
      spec_version: '1.0',
      name: 'existing',
      reasoning: { strategy: 'react', max_iterations: 5 },
    }
    render(
      <LoadExampleDropdown
        nodeId="n1"
        userId="u1"
        currentSpec={currentSpec as never}
        onApply={onApply}
      />,
    )
    const select = screen.getByRole('combobox')
    await userEvent.selectOptions(select, 'classifier')
    expect(screen.getByText(/will replace/i)).toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /apply/i }))
    expect(onApply).toHaveBeenCalledTimes(1)
  })

  it('cancel button does not call onApply', async () => {
    const onApply = vi.fn()
    const currentSpec = { spec_version: '1.0', name: 'x', reasoning: { strategy: 'cot', max_iterations: 3 } }
    render(
      <LoadExampleDropdown nodeId="n1" userId="u1" currentSpec={currentSpec as never} onApply={onApply} />,
    )
    const select = screen.getByRole('combobox')
    await userEvent.selectOptions(select, 'classifier')
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onApply).not.toHaveBeenCalled()
  })
})
