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
  'Repurpose my latest blog post into LinkedIn, Twitter, and Instagram content',
  'Write a 4-email nurture sequence and push it to Mailchimp',
  'Plan a product launch campaign — positioning, channels, timeline, and social calendar',
  'Audit my codebase for security vulnerabilities, leaked secrets, and dependency CVEs',
  'Build an ETL pipeline spec with data quality checks and analytics models',
  'Create a YouTube script, thumbnail concept, and SEO-optimised description',
] as const
