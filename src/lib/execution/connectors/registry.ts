/**
 * Connector dispatch table.
 *
 * Replaces the 100-line switch the executor used to carry. Adding a connector
 * is now: write the executor in its domain module, add the id to
 * CONNECTOR_PLUGIN_IDS, add one line here. The Record type is keyed by
 * ConnectorPluginId, so a missing or misspelled entry is a compile error rather
 * than an "Unknown connector" at runtime.
 */

import type { ConnectorExecutor, ConnectorPluginId } from "./types"
import { executeGitHub } from "./github"
import { executeSlack, executeNotion, executeHubSpot, executeZendesk } from "./workplace"
import { executeGoogleDrive, executeGmail } from "./google-workspace"
import {
  executeOutlook,
  executeMailchimp,
  executeSendGrid,
  executeMailerlite,
  executeKlaviyo,
} from "./email"
import {
  executeTwitter,
  executeLinkedIn,
  executeInstagram,
  executeYouTube,
  executeFacebookPages,
} from "./social"
import { executeWebhook, executeSupabase } from "./web"
import { executeStoryForgeRenderer, executeFirecrawl, executeStitch } from "./media"
import { executeClaudeCode, executeNotebookLM } from "./cli"
import {
  executeBrowserbase,
  executeVercelConnector,
  executeWhatsApp,
  executeTelegram,
  executeDiscord,
  executeClickUp,
  executeNoyzMachine,
  executeNeon,
  executeUpstash,
  executeElevenLabs,
  executeTriggerDev,
  executeRender,
  executeOpenClaw,
} from "./platform"
import {
  executeVertexAI,
  executeGoogleSearchConsole,
  executeGooglePageSpeed,
  executeGoogleIndexing,
  executeGoogleKnowledgeGraph,
  executeGoogleSafeBrowsing,
  executeGoogleSiteVerification,
} from "./google-apis"
import { executeAhrefs, executeSEMrush } from "./seo"

export const CONNECTOR_REGISTRY: Record<ConnectorPluginId, ConnectorExecutor> = {
  github: executeGitHub,
  slack: executeSlack,
  notion: executeNotion,
  hubspot: executeHubSpot,
  zendesk: executeZendesk,
  "google-drive": executeGoogleDrive,
  gmail: executeGmail,
  outlook: executeOutlook,
  mailchimp: executeMailchimp,
  sendgrid: executeSendGrid,
  mailerlite: executeMailerlite,
  klaviyo: executeKlaviyo,
  webhook: executeWebhook,
  twitter: executeTwitter,
  "linkedin-connector": executeLinkedIn,
  instagram: executeInstagram,
  "youtube-connector": executeYouTube,
  "facebook-pages": executeFacebookPages,
  supabase: executeSupabase,
  // StoryForge polls a render job; it derives its own long deadline rather than
  // taking the dispatcher's per-call timeout (preserved from the old switch).
  "storyforge-renderer": (config, upstream, signal) =>
    executeStoryForgeRenderer(config, upstream, signal),
  firecrawl: executeFirecrawl,
  stitch: executeStitch,
  "claude-code": executeClaudeCode,
  browserbase: executeBrowserbase,
  "vercel-connector": executeVercelConnector,
  whatsapp: executeWhatsApp,
  telegram: executeTelegram,
  discord: executeDiscord,
  clickup: executeClickUp,
  "noyz-machine": executeNoyzMachine,
  neon: executeNeon,
  upstash: executeUpstash,
  elevenlabs: executeElevenLabs,
  "trigger-dev": executeTriggerDev,
  render: executeRender,
  openclaw: executeOpenClaw,
  notebooklm: executeNotebookLM,
  "vertex-ai": executeVertexAI,
  "google-search-console": executeGoogleSearchConsole,
  "google-pagespeed": executeGooglePageSpeed,
  "google-indexing": executeGoogleIndexing,
  "google-knowledge-graph": executeGoogleKnowledgeGraph,
  "google-safe-browsing": executeGoogleSafeBrowsing,
  "google-site-verification": executeGoogleSiteVerification,
  "ahrefs-connector": executeAhrefs,
  "semrush-connector": executeSEMrush,
}
