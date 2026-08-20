// Per-node advanced settings: the shape and defaults shared by the settings
// dialog, the specialist node, the chat input, and the demo page.
//
// Dependency-free data module (same convention as node-failure-policy.ts):
// several client components need only these values, and importing them from
// the 1,900-line settings dialog dragged the whole dialog into every bundle
// that touched a default. Keep this module free of imports.

export interface AdvancedSettings {
  // Look-Ahead
  lookAheadEnabled: boolean
  lookAheadInstruction: string
  // LLM Config
  temperature: number
  maxTokens: number
  systemPrompt: string
}

export const DEFAULT_ADVANCED_SETTINGS: AdvancedSettings = {
  lookAheadEnabled: false,
  lookAheadInstruction: '',
  temperature: 0.7,
  maxTokens: 4096,
  systemPrompt: '',
}
