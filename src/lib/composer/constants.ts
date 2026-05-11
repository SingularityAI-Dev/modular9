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
  'Repurpose my blog post into LinkedIn, X, and Instagram — enforce platform character limits with quality gates',
  'Build a 4-email nurture sequence with A/B subject lines, score each variant, and push the winner to Mailchimp',
  'Run a full security audit — OWASP scan, dependency CVEs, secret detection — escalate if any critical findings',
  'Plan a product launch: PRD → engineering feasibility → go-to-market plan → legal claims check → Slack notify',
  'Design an ETL pipeline with schema validation contracts, data quality gates, and downstream analytics models',
  'Review a contract for risk clauses, score RED/YELLOW/GREEN, auto-escalate RED to legal team via email',
  'Build me a Q&A workflow that answers from my uploaded PDF',
] as const
