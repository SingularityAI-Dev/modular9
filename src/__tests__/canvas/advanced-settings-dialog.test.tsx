// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  AdvancedSettingsDialog,
  DEFAULT_CONNECTOR_CONFIG,
} from '@/components/canvas/nodes/advanced-settings-dialog'
import { DEFAULT_ADVANCED_SETTINGS } from '@/lib/canvas/advanced-settings-defaults'
import { useCanvasStore } from '@/lib/canvas/store'

// Shell smoke tests for the decomposed settings dialog (remediation plan
// Phase 4): the right sections render per node kind, and Save persists the
// shell-owned state to the canvas store.

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ bases: [] }),
  }),
)

function renderDialog(over: Partial<Parameters<typeof AdvancedSettingsDialog>[0]> = {}) {
  return render(
    <AdvancedSettingsDialog
      open
      onOpenChange={() => {}}
      nodeId="n1"
      initialSettings={DEFAULT_ADVANCED_SETTINGS}
      pluginName="Code Review"
      pluginId="code-review"
      {...over}
    />,
  )
}

beforeEach(() => {
  useCanvasStore.getState().reset()
})

describe('AdvancedSettingsDialog shell', () => {
  it('specialist node renders look-ahead, LLM, logic, and custom skills sections; no connector section', () => {
    renderDialog()
    expect(screen.getByText('Look-Ahead Filter')).toBeInTheDocument()
    expect(screen.getByText('LLM Configuration')).toBeInTheDocument()
    expect(screen.getByText('Logic Configuration')).toBeInTheDocument()
    expect(screen.getByText('Custom Skills')).toBeInTheDocument()
    expect(screen.queryByText(/Connector$/)).not.toBeInTheDocument()
  })

  it('connector node renders the connector section and hides specialist-only sections', () => {
    renderDialog({ pluginId: 'github', pluginName: 'GitHub', initialConnectorConfig: DEFAULT_CONNECTOR_CONFIG })
    expect(screen.getByText('GitHub Connector')).toBeInTheDocument()
    expect(screen.getByText('Test Connection')).toBeInTheDocument()
    expect(screen.queryByText('LLM Configuration')).not.toBeInTheDocument()
    expect(screen.queryByText('Look-Ahead Filter')).not.toBeInTheDocument()
  })

  it('knowledge-base node renders the KB section', () => {
    renderDialog({ pluginId: 'knowledge-base', pluginName: 'Knowledge Base' })
    expect(screen.getByText('Select Knowledge Base')).toBeInTheDocument()
    expect(screen.getByText('On Retrieval Failure')).toBeInTheDocument()
  })

  it('Save persists settings and custom skills to the node and closes', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const store = useCanvasStore.getState()
    store.addNode({
      id: 'n1',
      type: 'specialist',
      position: { x: 0, y: 0 },
      data: { pluginId: 'code-review', pluginName: 'Code Review' },
    })

    renderDialog({ onOpenChange })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
    const node = useCanvasStore.getState().nodes.find((n) => n.id === 'n1')
    expect(node?.data.advancedSettings).toEqual(DEFAULT_ADVANCED_SETTINGS)
    expect(node?.data.activeCustomSkills).toEqual([])
  })
})
