/**
 * Composer View — constants for the AI Agent entry-point screen.
 *
 * Single source of truth for all Composer copy. Edit here to change headlines,
 * subtext, or example prompts without touching component code.
 */

export const COMPOSER_HEADLINE = 'Describe a workflow. Watch it build itself.'

export const COMPOSER_SUBTEXT =
  'Tell the AI agent what you need in plain English. It will design and build your workflow automatically.'

export const COMPOSER_EXAMPLES = [
  'Review my PRs for security issues and create Linear tasks for each finding',
  'Triage customer support tickets by severity and draft responses for standard issues',
  'Research target companies financially and draft personalised sales outreach',
  'Monitor a contract for legal risk, flag RED items and create a compliance checklist',
  'Run a daily equity research brief on my watchlist with macro overlay',
  'Take a product brief from PRD to go-to-market campaign plan',
] as const
