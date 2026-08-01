'use client'

import { useState, useEffect, useRef } from 'react'
import { GitBranch, Lock, Plug, Plus, Loader2, CheckCircle, AlertCircle, Database, Upload, Brain } from 'lucide-react'
import { CustomSkillSelector } from './custom-skill-selector'
import { LogicTab } from './logic-editor/logic-tab'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { useCanvasStore } from '@/lib/canvas/store'
import { CONNECTOR_IDS } from '@/lib/plugins/packs'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
import {
  DEFAULT_NODE_FAILURE_POLICY,
  type NodeFailurePolicy,
} from '@/lib/execution/node-failure-policy'
import type { LogicSpec } from '@logic-md/core'
import { getErrorMessage } from '@/lib/error-message'

// ---- Types ----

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

// ---- Connector Config ----

export const DEFAULT_CONNECTOR_CONFIG: ConnectorConfig = {
  action: '',
  auth: {},
  params: {},
}

// ---- Knowledge Base Config ----

export const DEFAULT_KB_CONFIG: KBRetrievalConfig = {
  knowledgeBaseId: '',
  topK: 5,
  similarityThreshold: 0.7,
  contextPosition: 'before',
  onFailure: DEFAULT_NODE_FAILURE_POLICY,
}


interface ConnectorMeta {
  label: string
  color: string
  authFields: { key: string; label: string; type: 'text' | 'password' | 'textarea'; placeholder: string }[]
  actions: { value: string; label: string; params: { key: string; label: string; placeholder: string }[] }[]
}

export const CONNECTOR_META: Record<string, ConnectorMeta> = {
  github: {
    label: 'GitHub',
    color: '#333',
    authFields: [
      { key: 'token', label: 'Personal Access Token', type: 'password', placeholder: 'ghp_...' },
    ],
    actions: [
      { value: 'create_issue', label: 'Create Issue', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'title', label: 'Title', placeholder: 'Issue title' },
        { key: 'labels', label: 'Labels', placeholder: 'bug, feature (comma-sep)' },
      ]},
      { value: 'add_pr_comment', label: 'Add PR Comment', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'pr_number', label: 'PR Number', placeholder: '123' },
      ]},
      { value: 'comment_issue', label: 'Comment on Issue', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'issue_number', label: 'Issue Number', placeholder: '123' },
      ]},
      { value: 'create_pr', label: 'Create Pull Request', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'title', label: 'Title', placeholder: 'PR title' },
        { key: 'head', label: 'Head Branch', placeholder: 'feature-branch' },
        { key: 'base', label: 'Base Branch', placeholder: 'main' },
      ]},
      { value: 'get_pr_diff', label: 'Get PR Diff', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'pr_number', label: 'PR Number', placeholder: '123' },
      ]},
      { value: 'get_contents', label: 'Read Files', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'path', label: 'Path(s)', placeholder: 'src/index.ts, src/lib (comma-sep; blank = root)' },
        { key: 'ref', label: 'Branch / Ref (optional)', placeholder: 'main' },
      ]},
      { value: 'get_tree', label: 'Get Repo Tree', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'ref', label: 'Branch / Ref (optional)', placeholder: 'main' },
      ]},
    ],
  },
  slack: {
    label: 'Slack',
    color: '#4A154B',
    authFields: [
      { key: 'token', label: 'Bot Token', type: 'password', placeholder: 'xoxb-...' },
    ],
    actions: [
      { value: 'send_message', label: 'Send Message', params: [
        { key: 'channel', label: 'Channel', placeholder: '#general or C01234...' },
        { key: 'thread_ts', label: 'Thread TS (optional)', placeholder: '1234567890.123456' },
      ]},
      { value: 'send_blocks', label: 'Send Blocks', params: [
        { key: 'channel', label: 'Channel', placeholder: '#general or C01234...' },
        { key: 'blocks', label: 'Blocks JSON', placeholder: '[{"type":"section",...}]' },
      ]},
    ],
  },
  notion: {
    label: 'Notion',
    color: '#000000',
    authFields: [
      { key: 'token', label: 'Integration Token', type: 'password', placeholder: 'ntn_...' },
    ],
    actions: [
      { value: 'create_page', label: 'Create Page', params: [
        { key: 'parent_page_id', label: 'Parent Page ID', placeholder: 'abc123...' },
        { key: 'title', label: 'Page Title', placeholder: 'My Page' },
      ]},
      { value: 'append_to_page', label: 'Append to Page', params: [
        { key: 'page_id', label: 'Page ID', placeholder: 'abc123...' },
      ]},
      { value: 'create_database_entry', label: 'Create DB Entry', params: [
        { key: 'database_id', label: 'Database ID', placeholder: 'abc123...' },
        { key: 'properties', label: 'Properties JSON', placeholder: '{"Name":{"title":[...]}}' },
      ]},
    ],
  },
  hubspot: {
    label: 'HubSpot',
    color: '#FF7A59',
    authFields: [
      { key: 'token', label: 'Private App Token', type: 'password', placeholder: 'pat-...' },
    ],
    actions: [
      { value: 'create_contact', label: 'Create Contact', params: [
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
        { key: 'firstname', label: 'First Name', placeholder: 'John' },
        { key: 'lastname', label: 'Last Name', placeholder: 'Doe' },
        { key: 'company', label: 'Company', placeholder: 'Acme Inc' },
      ]},
      { value: 'create_deal', label: 'Create Deal', params: [
        { key: 'dealname', label: 'Deal Name', placeholder: 'New Deal' },
        { key: 'stage', label: 'Stage', placeholder: 'appointmentscheduled' },
        { key: 'amount', label: 'Amount', placeholder: '1000' },
      ]},
      { value: 'add_note', label: 'Add Note', params: [
        { key: 'contact_id', label: 'Contact ID', placeholder: '123' },
      ]},
    ],
  },
  zendesk: {
    label: 'Zendesk',
    color: '#03363D',
    authFields: [
      { key: 'subdomain', label: 'Subdomain', type: 'text', placeholder: 'yourcompany' },
      { key: 'email', label: 'Agent Email', type: 'text', placeholder: 'agent@company.com' },
      { key: 'token', label: 'API Token', type: 'password', placeholder: 'your-api-token' },
    ],
    actions: [
      { value: 'create_ticket', label: 'Create Ticket', params: [
        { key: 'subject', label: 'Subject', placeholder: 'Ticket subject' },
        { key: 'priority', label: 'Priority', placeholder: 'low | normal | high | urgent' },
        { key: 'requester_email', label: 'Requester Email', placeholder: 'user@example.com' },
      ]},
      { value: 'update_ticket', label: 'Update Ticket', params: [
        { key: 'ticket_id', label: 'Ticket ID', placeholder: '123' },
        { key: 'status', label: 'Status', placeholder: 'open | pending | solved' },
        { key: 'comment', label: 'Comment', placeholder: 'Update comment' },
      ]},
      { value: 'add_comment', label: 'Add Comment', params: [
        { key: 'ticket_id', label: 'Ticket ID', placeholder: '123' },
      ]},
    ],
  },
  'google-drive': {
    label: 'Google Drive',
    color: '#4285F4',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'create_doc', label: 'Create Document', params: [
        { key: 'title', label: 'Document Title', placeholder: 'My Document' },
      ]},
      { value: 'upload_file', label: 'Upload File', params: [
        { key: 'filename', label: 'Filename', placeholder: 'report.txt' },
        { key: 'mime_type', label: 'MIME Type', placeholder: 'text/plain' },
        { key: 'folder_id', label: 'Folder ID (optional)', placeholder: '1abc...' },
      ]},
      { value: 'append_to_doc', label: 'Append to Document', params: [
        { key: 'doc_id', label: 'Document ID', placeholder: '1abc...' },
      ]},
    ],
  },
  gmail: {
    label: 'Gmail',
    color: '#ea4335',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'send_email', label: 'Send Email', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Email subject' },
      ]},
      { value: 'create_draft', label: 'Create Draft', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Draft subject' },
      ]},
    ],
  },
  outlook: {
    label: 'Outlook',
    color: '#0078d4',
    authFields: [
      { key: 'token', label: 'Access Token', type: 'password', placeholder: 'eyJ...' },
    ],
    actions: [
      { value: 'send_email', label: 'Send Email', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Email subject' },
      ]},
      { value: 'create_draft', label: 'Create Draft', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Draft subject' },
      ]},
    ],
  },
  mailchimp: {
    label: 'Mailchimp',
    color: '#ffe01b',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'abc123-us1' },
    ],
    actions: [
      { value: 'create_campaign', label: 'Create Campaign', params: [
        { key: 'list_id', label: 'List ID', placeholder: 'abc123...' },
        { key: 'subject', label: 'Subject', placeholder: 'Campaign subject' },
      ]},
      { value: 'add_subscriber', label: 'Add Subscriber', params: [
        { key: 'list_id', label: 'List ID', placeholder: 'abc123...' },
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
      ]},
    ],
  },
  sendgrid: {
    label: 'SendGrid',
    color: '#1a82e2',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'SG...' },
    ],
    actions: [
      { value: 'send_email', label: 'Send Email', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'from', label: 'From', placeholder: 'sender@yourdomain.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Email subject' },
      ]},
      { value: 'send_template', label: 'Send Template Email', params: [
        { key: 'template_id', label: 'Template ID', placeholder: 'd-abc123...' },
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
      ]},
    ],
  },
  mailerlite: {
    label: 'Mailerlite',
    color: '#70b244',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'eyJ...' },
    ],
    actions: [
      { value: 'add_subscriber', label: 'Add Subscriber', params: [
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
        { key: 'group_id', label: 'Group ID (optional)', placeholder: '123456' },
      ]},
      { value: 'create_campaign', label: 'Create Campaign', params: [
        { key: 'subject', label: 'Subject', placeholder: 'Campaign subject' },
        { key: 'group_id', label: 'Group ID', placeholder: '123456' },
      ]},
    ],
  },
  klaviyo: {
    label: 'Klaviyo',
    color: '#1b5e20',
    authFields: [
      { key: 'api_key', label: 'Private API Key', type: 'password', placeholder: 'pk_...' },
    ],
    actions: [
      { value: 'create_profile', label: 'Create/Update Profile', params: [
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
      ]},
      { value: 'add_to_list', label: 'Add to List', params: [
        { key: 'list_id', label: 'List ID', placeholder: 'abc123...' },
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
      ]},
    ],
  },
  twitter: {
    label: 'Twitter / X',
    color: '#1da1f2',
    authFields: [
      { key: 'bearer_token', label: 'Bearer Token', type: 'password', placeholder: 'AAAA...' },
    ],
    actions: [
      { value: 'post_tweet', label: 'Post Tweet', params: [
        { key: 'text', label: 'Tweet Text', placeholder: 'What is happening?' },
      ]},
      { value: 'send_dm', label: 'Send Direct Message', params: [
        { key: 'recipient_id', label: 'Recipient User ID', placeholder: '123456789' },
      ]},
    ],
  },
  'linkedin-connector': {
    label: 'LinkedIn',
    color: '#0077b5',
    authFields: [
      { key: 'access_token', label: 'Access Token', type: 'password', placeholder: 'AQV...' },
    ],
    actions: [
      { value: 'create_post', label: 'Create Post', params: [
        { key: 'visibility', label: 'Visibility', placeholder: 'PUBLIC | CONNECTIONS' },
      ]},
      { value: 'share_article', label: 'Share Article', params: [
        { key: 'url', label: 'Article URL', placeholder: 'https://...' },
        { key: 'title', label: 'Title', placeholder: 'Article title' },
      ]},
    ],
  },
  instagram: {
    label: 'Instagram',
    color: '#e1306c',
    authFields: [
      { key: 'access_token', label: 'Access Token', type: 'password', placeholder: 'IGQ...' },
      { key: 'ig_user_id', label: 'Instagram User ID', type: 'text', placeholder: '17841...' },
    ],
    actions: [
      { value: 'create_media', label: 'Create Media Post', params: [
        { key: 'image_url', label: 'Image URL', placeholder: 'https://...' },
        { key: 'caption', label: 'Caption', placeholder: 'Post caption' },
      ]},
      { value: 'create_story', label: 'Create Story', params: [
        { key: 'image_url', label: 'Image URL', placeholder: 'https://...' },
      ]},
    ],
  },
  'youtube-connector': {
    label: 'YouTube',
    color: '#ff0000',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'AIza...' },
      { key: 'access_token', label: 'OAuth Token', type: 'password', placeholder: 'ya29...' },
    ],
    actions: [
      { value: 'upload_video', label: 'Upload Video', params: [
        { key: 'title', label: 'Title', placeholder: 'Video title' },
        { key: 'description', label: 'Description', placeholder: 'Video description' },
        { key: 'privacy', label: 'Privacy', placeholder: 'public | unlisted | private' },
      ]},
      { value: 'update_metadata', label: 'Update Metadata', params: [
        { key: 'video_id', label: 'Video ID', placeholder: 'dQw4w9WgXcQ' },
        { key: 'title', label: 'Title', placeholder: 'Updated title' },
      ]},
    ],
  },
  'facebook-pages': {
    label: 'Facebook Pages',
    color: '#1877f2',
    authFields: [
      { key: 'page_access_token', label: 'Page Access Token', type: 'password', placeholder: 'EAA...' },
      { key: 'page_id', label: 'Page ID', type: 'text', placeholder: '123456789' },
    ],
    actions: [
      { value: 'create_post', label: 'Create Post', params: [
        { key: 'message', label: 'Message', placeholder: 'Post content' },
      ]},
      { value: 'share_link', label: 'Share Link', params: [
        { key: 'link', label: 'URL', placeholder: 'https://...' },
        { key: 'message', label: 'Message', placeholder: 'Link description' },
      ]},
    ],
  },
  supabase: {
    label: 'Supabase',
    color: '#3ecf8e',
    authFields: [
      { key: 'supabase_url', label: 'Project URL', type: 'text', placeholder: 'https://xyz.supabase.co' },
      { key: 'anon_key', label: 'Anon Key', type: 'password', placeholder: 'eyJhbG...' },
      { key: 'service_key', label: 'Service Key (optional)', type: 'password', placeholder: 'eyJhbG...' },
    ],
    actions: [
      { value: 'select', label: 'Select (Query)', params: [
        { key: 'table', label: 'Table', placeholder: 'users' },
        { key: 'filter', label: 'PostgREST Filter', placeholder: 'id=eq.1&select=*' },
      ]},
      { value: 'insert', label: 'Insert Row', params: [
        { key: 'table', label: 'Table', placeholder: 'users' },
      ]},
      { value: 'rpc', label: 'Call RPC Function', params: [
        { key: 'function', label: 'Function Name', placeholder: 'my_function' },
      ]},
      { value: 'invoke', label: 'Invoke Edge Function', params: [
        { key: 'function', label: 'Function Name', placeholder: 'my-edge-fn' },
      ]},
    ],
  },
  webhook: {
    label: 'Webhook',
    color: '#888780',
    authFields: [
      { key: 'url', label: 'Webhook URL', type: 'text', placeholder: 'https://example.com/hook' },
      { key: 'secret', label: 'Secret (optional)', type: 'password', placeholder: 'signing-secret' },
    ],
    actions: [
      { value: 'post', label: 'POST', params: [
        { key: 'content_type', label: 'Content-Type', placeholder: 'application/json' },
      ]},
      { value: 'put', label: 'PUT', params: [
        { key: 'content_type', label: 'Content-Type', placeholder: 'application/json' },
      ]},
    ],
  },
  'storyforge-renderer': {
    label: 'StoryForge Renderer',
    color: '#8B5CF6',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'sf_...' },
      { key: 'render_url', label: 'Render URL', type: 'text', placeholder: 'https://storyforge-vfm5.onrender.com' },
    ],
    actions: [
      { value: 'render_video', label: 'Render Video', params: [
        { key: 'title', label: 'Title', placeholder: 'My Video' },
        { key: 'voice', label: 'Voice (optional)', placeholder: 'en-US-Neural2-F' },
        { key: 'resolution', label: 'Resolution (optional)', placeholder: '1080p' },
      ]},
    ],
  },
  firecrawl: {
    label: 'Firecrawl',
    color: '#FF6B35',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'fc-...' },
    ],
    actions: [
      { value: 'scrape', label: 'Scrape Page', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
      ]},
      { value: 'crawl', label: 'Crawl Site', params: [
        { key: 'url', label: 'Start URL', placeholder: 'https://example.com' },
        { key: 'limit', label: 'Page Limit', placeholder: '10' },
      ]},
      { value: 'extract', label: 'Extract Data', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
        { key: 'prompt', label: 'Extraction Prompt', placeholder: 'Extract pricing data...' },
      ]},
    ],
  },
  stitch: {
    label: 'Stitch',
    color: '#7C3AED',
    authFields: [
      { key: 'api_key', label: 'OAuth Token or API Key', type: 'password', placeholder: 'ya29... or AIza...' },
      { key: 'project_id', label: 'GCP Project ID', type: 'text', placeholder: 'my-gcp-project' },
    ],
    actions: [
      { value: 'generate', label: 'Generate Design', params: [
        { key: 'style', label: 'Style', placeholder: 'modern | minimal | bold' },
      ]},
      { value: 'get_html', label: 'Export HTML', params: [
        { key: 'design_id', label: 'Design ID', placeholder: 'des_...' },
      ]},
      { value: 'get_image', label: 'Export Image', params: [
        { key: 'design_id', label: 'Design ID', placeholder: 'des_...' },
        { key: 'format', label: 'Format', placeholder: 'png | jpg | svg' },
      ]},
    ],
  },
  'claude-code': {
    label: 'Claude Code',
    color: '#D4A574',
    authFields: [
      { key: 'model', label: 'Model (optional)', type: 'text', placeholder: 'sonnet (default) | opus | haiku' },
      { key: 'effort', label: 'Effort (optional)', type: 'text', placeholder: 'low | medium | high | max' },
      { key: 'permission_mode', label: 'Permission Mode', type: 'text', placeholder: 'default | plan | auto' },
      { key: 'max_budget', label: 'Max Budget USD (optional)', type: 'text', placeholder: '5.00' },
    ],
    actions: [
      { value: 'prompt', label: 'Run Prompt', params: [
        { key: 'add_dir', label: 'Working Directory (optional)', placeholder: '/path/to/project' },
      ]},
      { value: 'generate_code', label: 'Generate Code', params: [
        { key: 'language', label: 'Language', placeholder: 'typescript' },
        { key: 'add_dir', label: 'Working Directory (optional)', placeholder: '/path/to/project' },
      ]},
      { value: 'review_code', label: 'Review Code', params: [
        { key: 'add_dir', label: 'Working Directory (optional)', placeholder: '/path/to/project' },
      ]},
    ],
  },
  browserbase: {
    label: 'Browserbase',
    color: '#1E40AF',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'bb_...' },
      { key: 'project_id', label: 'Project ID', type: 'text', placeholder: 'proj_...' },
    ],
    actions: [
      { value: 'screenshot', label: 'Take Screenshot', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
      ]},
      { value: 'trace', label: 'Performance Trace', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
      ]},
    ],
  },
  'vercel-connector': {
    label: 'Vercel',
    color: '#000000',
    authFields: [
      { key: 'token', label: 'API Token', type: 'password', placeholder: 'vercel_...' },
    ],
    actions: [
      { value: 'deploy', label: 'Deploy', params: [
        { key: 'project', label: 'Project Name', placeholder: 'my-app' },
        { key: 'repo', label: 'GitHub Repo', placeholder: 'owner/repo' },
        { key: 'ref', label: 'Git Ref', placeholder: 'main' },
        { key: 'target', label: 'Target', placeholder: 'preview | production' },
      ]},
      { value: 'get_deployment', label: 'Get Deployment', params: [
        { key: 'deployment_id', label: 'Deployment ID', placeholder: 'dpl_...' },
      ]},
      { value: 'get_logs', label: 'Get Logs', params: [
        { key: 'deployment_id', label: 'Deployment ID', placeholder: 'dpl_...' },
      ]},
    ],
  },
  whatsapp: {
    label: 'WhatsApp',
    color: '#25D366',
    authFields: [
      { key: 'number_type', label: 'Number Type', type: 'text', placeholder: 'dedicated' },
      { key: 'session_id', label: 'Session ID', type: 'text', placeholder: 'auto-generated' },
    ],
    actions: [
      { value: 'send_message', label: 'Send Message', params: [
        { key: 'to', label: 'Recipient Phone', placeholder: '+27821234567' },
      ]},
      { value: 'send_media', label: 'Send Media', params: [
        { key: 'to', label: 'Recipient Phone', placeholder: '+27821234567' },
        { key: 'media_url', label: 'Media URL', placeholder: 'https://...' },
        { key: 'media_type', label: 'Type', placeholder: 'image | video | document' },
      ]},
    ],
  },
  telegram: {
    label: 'Telegram',
    color: '#0088CC',
    authFields: [
      { key: 'bot_token', label: 'Bot Token', type: 'password', placeholder: '123456:ABC-DEF...' },
    ],
    actions: [
      { value: 'send_message', label: 'Send Message', params: [
        { key: 'chat_id', label: 'Chat ID', placeholder: '-100123456789' },
        { key: 'parse_mode', label: 'Parse Mode', placeholder: 'HTML | Markdown' },
      ]},
      { value: 'send_photo', label: 'Send Photo', params: [
        { key: 'chat_id', label: 'Chat ID', placeholder: '-100123456789' },
        { key: 'photo_url', label: 'Photo URL', placeholder: 'https://...' },
      ]},
      { value: 'send_document', label: 'Send Document', params: [
        { key: 'chat_id', label: 'Chat ID', placeholder: '-100123456789' },
        { key: 'document_url', label: 'Document URL', placeholder: 'https://...' },
      ]},
    ],
  },
  discord: {
    label: 'Discord',
    color: '#5865F2',
    authFields: [
      { key: 'bot_token', label: 'Bot Token (optional)', type: 'password', placeholder: 'MTk...' },
      { key: 'webhook_url', label: 'Webhook URL (optional)', type: 'text', placeholder: 'https://discord.com/api/webhooks/...' },
    ],
    actions: [
      { value: 'send_message', label: 'Send Message (Bot)', params: [
        { key: 'channel_id', label: 'Channel ID', placeholder: '1234567890' },
      ]},
      { value: 'send_webhook', label: 'Send via Webhook', params: [
        { key: 'username', label: 'Username (optional)', placeholder: 'Modular9' },
      ]},
      { value: 'send_embed', label: 'Send Embed (Bot)', params: [
        { key: 'channel_id', label: 'Channel ID', placeholder: '1234567890' },
        { key: 'title', label: 'Embed Title', placeholder: 'Workflow Output' },
        { key: 'color', label: 'Color Hex', placeholder: '5865F2' },
      ]},
    ],
  },
  clickup: {
    label: 'ClickUp',
    color: '#7B68EE',
    authFields: [
      { key: 'token', label: 'API Token', type: 'password', placeholder: 'pk_...' },
    ],
    actions: [
      { value: 'create_task', label: 'Create Task', params: [
        { key: 'list_id', label: 'List ID', placeholder: '123456789' },
        { key: 'name', label: 'Task Name', placeholder: 'New task' },
        { key: 'status', label: 'Status (optional)', placeholder: 'to do' },
        { key: 'priority', label: 'Priority (1-4)', placeholder: '3' },
        { key: 'tags', label: 'Tags (comma-sep)', placeholder: 'bug, urgent' },
      ]},
      { value: 'update_task', label: 'Update Task', params: [
        { key: 'task_id', label: 'Task ID', placeholder: 'abc123' },
        { key: 'status', label: 'Status', placeholder: 'in progress' },
        { key: 'priority', label: 'Priority (1-4)', placeholder: '2' },
      ]},
      { value: 'add_comment', label: 'Add Comment', params: [
        { key: 'task_id', label: 'Task ID', placeholder: 'abc123' },
      ]},
      { value: 'get_tasks', label: 'Get Tasks', params: [
        { key: 'list_id', label: 'List ID', placeholder: '123456789' },
      ]},
    ],
  },
  'noyz-machine': {
    label: 'Noyz Machine',
    color: '#FF2D55',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'nz_...' },
      { key: 'base_url', label: 'API URL (optional)', type: 'text', placeholder: 'https://api.noyzmachine.com' },
    ],
    actions: [
      { value: 'create_post', label: 'Create Post', params: [
        { key: 'title', label: 'Title (optional)', placeholder: 'Post title' },
        { key: 'tags', label: 'Tags (comma-sep)', placeholder: 'music, release' },
        { key: 'workspace_id', label: 'Workspace ID (optional)', placeholder: 'ws_...' },
      ]},
      { value: 'update_post', label: 'Update Post', params: [
        { key: 'post_id', label: 'Post ID', placeholder: 'post_...' },
        { key: 'title', label: 'Title (optional)', placeholder: 'Updated title' },
      ]},
      { value: 'get_feed', label: 'Get Feed', params: [
        { key: 'limit', label: 'Limit', placeholder: '20' },
      ]},
    ],
  },
  neon: {
    label: 'Neon',
    color: '#00E599',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'neon_...' },
      { key: 'connection_string', label: 'Connection String', type: 'password', placeholder: 'postgresql://user:pass@host/db' },
    ],
    actions: [
      { value: 'sql_query', label: 'SQL Query', params: [
        { key: 'query', label: 'SQL Query', placeholder: 'SELECT * FROM users LIMIT 10' },
      ]},
      { value: 'list_projects', label: 'List Projects', params: []},
      { value: 'get_branches', label: 'Get Branches', params: [
        { key: 'project_id', label: 'Project ID', placeholder: 'proj-...' },
      ]},
    ],
  },
  upstash: {
    label: 'Upstash',
    color: '#00C48D',
    authFields: [
      { key: 'redis_url', label: 'Redis REST URL', type: 'text', placeholder: 'https://xyz.upstash.io' },
      { key: 'redis_token', label: 'Redis REST Token', type: 'password', placeholder: 'AXxx...' },
      { key: 'qstash_token', label: 'QStash Token (optional)', type: 'password', placeholder: 'eyJ...' },
    ],
    actions: [
      { value: 'redis_command', label: 'Redis Command', params: [
        { key: 'command', label: 'Command', placeholder: 'GET mykey' },
      ]},
      { value: 'qstash_publish', label: 'QStash Publish', params: [
        { key: 'destination', label: 'Destination URL', placeholder: 'https://myapp.com/api/webhook' },
      ]},
      { value: 'qstash_schedule', label: 'QStash Schedule', params: [
        { key: 'destination', label: 'Destination URL', placeholder: 'https://myapp.com/api/cron' },
        { key: 'cron', label: 'Cron Expression', placeholder: '0 * * * *' },
      ]},
    ],
  },
  elevenlabs: {
    label: 'ElevenLabs',
    color: '#000000',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'sk_...' },
    ],
    actions: [
      { value: 'text_to_speech', label: 'Text to Speech', params: [
        { key: 'voice_id', label: 'Voice ID', placeholder: '21m00Tcm4TlvDq8ikWAM' },
        { key: 'model_id', label: 'Model (optional)', placeholder: 'eleven_multilingual_v2' },
        { key: 'stability', label: 'Stability (0-1)', placeholder: '0.5' },
        { key: 'similarity_boost', label: 'Similarity Boost (0-1)', placeholder: '0.75' },
      ]},
      { value: 'list_voices', label: 'List Voices', params: []},
      { value: 'get_voice', label: 'Get Voice Details', params: [
        { key: 'voice_id', label: 'Voice ID', placeholder: '21m00Tcm4...' },
      ]},
    ],
  },
  'trigger-dev': {
    label: 'Trigger.dev',
    color: '#A8FF53',
    authFields: [
      { key: 'secret_key', label: 'Secret Key', type: 'password', placeholder: 'tr_dev_...' },
      { key: 'api_url', label: 'API URL (optional)', type: 'text', placeholder: 'https://api.trigger.dev' },
    ],
    actions: [
      { value: 'trigger_job', label: 'Trigger Job', params: [
        { key: 'task_id', label: 'Task ID', placeholder: 'my-task' },
        { key: 'payload', label: 'Payload JSON', placeholder: '{"key": "value"}' },
      ]},
      { value: 'get_run', label: 'Get Run Status', params: [
        { key: 'run_id', label: 'Run ID', placeholder: 'run_...' },
      ]},
      { value: 'list_runs', label: 'List Runs', params: [
        { key: 'task_id', label: 'Task ID (optional)', placeholder: 'my-task' },
        { key: 'limit', label: 'Limit', placeholder: '10' },
      ]},
    ],
  },
  render: {
    label: 'Render',
    color: '#46E3B7',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'rnd_...' },
    ],
    actions: [
      { value: 'list_services', label: 'List Services', params: [
        { key: 'limit', label: 'Limit', placeholder: '20' },
      ]},
      { value: 'trigger_deploy', label: 'Trigger Deploy', params: [
        { key: 'service_id', label: 'Service ID', placeholder: 'srv-...' },
        { key: 'clear_cache', label: 'Clear Cache', placeholder: 'do_not_clear | clear' },
      ]},
      { value: 'get_deploy', label: 'Get Deploy Status', params: [
        { key: 'service_id', label: 'Service ID', placeholder: 'srv-...' },
        { key: 'deploy_id', label: 'Deploy ID', placeholder: 'dep-...' },
      ]},
    ],
  },
  openclaw: {
    label: 'OpenClaw',
    color: '#6366F1',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'oc_...' },
      { key: 'base_url', label: 'API URL (optional)', type: 'text', placeholder: 'https://api.openclaw.io' },
    ],
    actions: [
      { value: 'create_contract', label: 'Create Contract', params: [
        { key: 'template_id', label: 'Template ID (optional)', placeholder: 'tmpl_...' },
        { key: 'title', label: 'Title', placeholder: 'Service Agreement' },
      ]},
      { value: 'get_contract', label: 'Get Contract', params: [
        { key: 'contract_id', label: 'Contract ID', placeholder: 'ctr_...' },
      ]},
      { value: 'send_for_signature', label: 'Send for Signature', params: [
        { key: 'contract_id', label: 'Contract ID', placeholder: 'ctr_...' },
        { key: 'signers', label: 'Signers JSON', placeholder: '[{"email":"user@example.com","name":"User"}]' },
      ]},
    ],
  },
  notebooklm: {
    label: 'NotebookLM',
    color: '#FBBC04',
    authFields: [],
    actions: [
      { value: 'create_notebook', label: 'Create Notebook', params: [
        { key: 'title', label: 'Title', placeholder: 'My Research' },
      ]},
      { value: 'add_source', label: 'Add Source', params: [
        { key: 'notebook_id', label: 'Notebook ID', placeholder: 'notebook-abc123' },
        { key: 'source_url', label: 'Source URL', placeholder: 'https://... or ./file.pdf' },
      ]},
      { value: 'ask', label: 'Ask Question', params: [
        { key: 'notebook_id', label: 'Notebook ID', placeholder: 'notebook-abc123' },
        { key: 'question', label: 'Question (or use upstream)', placeholder: 'What are the key themes?' },
      ]},
      { value: 'generate_audio', label: 'Generate Audio Overview', params: [
        { key: 'notebook_id', label: 'Notebook ID', placeholder: 'notebook-abc123' },
        { key: 'instructions', label: 'Instructions (optional)', placeholder: 'make it engaging' },
      ]},
      { value: 'generate_video', label: 'Generate Video', params: [
        { key: 'notebook_id', label: 'Notebook ID', placeholder: 'notebook-abc123' },
        { key: 'style', label: 'Style', placeholder: 'whiteboard | cinematic' },
      ]},
      { value: 'generate_quiz', label: 'Generate Quiz', params: [
        { key: 'notebook_id', label: 'Notebook ID', placeholder: 'notebook-abc123' },
        { key: 'difficulty', label: 'Difficulty', placeholder: 'easy | medium | hard' },
      ]},
      { value: 'generate_flashcards', label: 'Generate Flashcards', params: [
        { key: 'notebook_id', label: 'Notebook ID', placeholder: 'notebook-abc123' },
      ]},
      { value: 'list_notebooks', label: 'List Notebooks', params: []},
    ],
  },
  'vertex-ai': {
    label: 'Vertex AI',
    color: '#4285F4',
    authFields: [
      { key: 'api_key', label: 'Gemini API Key (BYOK)', type: 'password', placeholder: 'AIza...' },
    ],
    actions: [
      { value: 'generate_text', label: 'Generate Text', params: [
        { key: 'model', label: 'Model', placeholder: 'gemini-2.5-flash' },
        { key: 'system_instruction', label: 'System Instruction (optional)', placeholder: 'You are a helpful assistant' },
        { key: 'temperature', label: 'Temperature (0-2)', placeholder: '1.0' },
        { key: 'max_tokens', label: 'Max Tokens (optional)', placeholder: '8192' },
      ]},
      { value: 'generate_image', label: 'Generate Image (Imagen)', params: [
        { key: 'model', label: 'Model', placeholder: 'imagen-3.0-generate-002' },
        { key: 'sample_count', label: 'Sample Count', placeholder: '1' },
        { key: 'aspect_ratio', label: 'Aspect Ratio', placeholder: '1:1 | 16:9 | 9:16' },
      ]},
      { value: 'embed_text', label: 'Embed Text', params: [
        { key: 'model', label: 'Model', placeholder: 'text-embedding-005' },
      ]},
      { value: 'count_tokens', label: 'Count Tokens', params: [
        { key: 'model', label: 'Model', placeholder: 'gemini-2.5-flash' },
      ]},
      { value: 'list_models', label: 'List Models', params: []},
    ],
  },
  'google-search-console': {
    label: 'Google Search Console',
    color: '#4285F4',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'query_analytics', label: 'Query Analytics', params: [
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
        { key: 'start_date', label: 'Start Date', placeholder: 'YYYY-MM-DD (default: 28 days ago)' },
        { key: 'end_date', label: 'End Date', placeholder: 'YYYY-MM-DD (default: today)' },
        { key: 'dimensions', label: 'Dimensions', placeholder: 'query,page (comma-sep)' },
        { key: 'row_limit', label: 'Row Limit', placeholder: '25' },
        { key: 'query_filter', label: 'Query Filter (optional)', placeholder: 'keyword to filter by' },
      ]},
      { value: 'inspect_url', label: 'Inspect URL', params: [
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
        { key: 'url', label: 'URL to Inspect', placeholder: 'https://example.com/page' },
      ]},
      { value: 'submit_sitemap', label: 'Submit Sitemap', params: [
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
        { key: 'sitemap_url', label: 'Sitemap URL', placeholder: 'https://example.com/sitemap.xml' },
      ]},
      { value: 'list_sitemaps', label: 'List Sitemaps', params: [
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
      ]},
    ],
  },
  'google-pagespeed': {
    label: 'PageSpeed Insights',
    color: '#0F9D58',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'AIza...' },
    ],
    actions: [
      { value: 'analyze_url', label: 'Full Lighthouse Audit', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
        { key: 'strategy', label: 'Strategy', placeholder: 'mobile | desktop' },
        { key: 'categories', label: 'Categories', placeholder: 'performance,accessibility,best-practices,seo' },
      ]},
      { value: 'get_cwv', label: 'Core Web Vitals Only', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
        { key: 'strategy', label: 'Strategy', placeholder: 'mobile | desktop' },
      ]},
      { value: 'batch_analyze', label: 'Batch Analyze', params: [
        { key: 'urls', label: 'URLs (newline-separated)', placeholder: 'https://example.com\nhttps://example.com/about' },
        { key: 'strategy', label: 'Strategy', placeholder: 'mobile | desktop' },
      ]},
    ],
  },
  'google-indexing': {
    label: 'Google Indexing API',
    color: '#FBBC04',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'submit_url', label: 'Submit URL for Indexing', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com/new-page' },
      ]},
      { value: 'remove_url', label: 'Remove URL from Index', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com/old-page' },
      ]},
      { value: 'get_status', label: 'Check Index Status', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com/page' },
      ]},
      { value: 'batch_submit', label: 'Batch Submit URLs', params: [
        { key: 'urls', label: 'URLs (newline-separated)', placeholder: 'https://example.com/page1\nhttps://example.com/page2' },
      ]},
    ],
  },
  'google-knowledge-graph': {
    label: 'Knowledge Graph',
    color: '#DB4437',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'AIza...' },
    ],
    actions: [
      { value: 'search_entities', label: 'Search Entities', params: [
        { key: 'query', label: 'Query', placeholder: 'Search term or name' },
        { key: 'types', label: 'Types (optional)', placeholder: 'Person,Organization' },
        { key: 'limit', label: 'Limit', placeholder: '10' },
      ]},
      { value: 'get_entity', label: 'Get Entity by ID', params: [
        { key: 'entity_id', label: 'Entity ID (MID)', placeholder: '/m/0d6lp' },
      ]},
    ],
  },
  'google-safe-browsing': {
    label: 'Safe Browsing',
    color: '#EA4335',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'AIza...' },
    ],
    actions: [
      { value: 'check_url', label: 'Check URL', params: [
        { key: 'url', label: 'URL', placeholder: 'https://example.com' },
      ]},
      { value: 'batch_check', label: 'Batch Check URLs', params: [
        { key: 'urls', label: 'URLs (newline-separated)', placeholder: 'https://example.com\nhttps://suspicious.site' },
      ]},
      { value: 'get_threat_lists', label: 'Get Threat Lists', params: []},
    ],
  },
  'google-site-verification': {
    label: 'Site Verification',
    color: '#34A853',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'get_token', label: 'Get Verification Token', params: [
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
        { key: 'verification_method', label: 'Method', placeholder: 'META | DNS_TXT | FILE | ANALYTICS' },
      ]},
      { value: 'verify_site', label: 'Verify Site', params: [
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
        { key: 'verification_method', label: 'Method', placeholder: 'META | DNS_TXT | FILE' },
      ]},
      { value: 'list_verified', label: 'List Verified Sites', params: []},
    ],
  },
  'ahrefs-connector': {
    label: 'Ahrefs',
    color: '#FF6B35',
    authFields: [
      { key: 'token', label: 'Bearer Token', type: 'password', placeholder: 'ahrefs_...' },
    ],
    actions: [
      { value: 'get_backlinks', label: 'Get Backlinks', params: [
        { key: 'target', label: 'Target Domain/URL', placeholder: 'example.com' },
        { key: 'mode', label: 'Mode', placeholder: 'domain | prefix | exact' },
        { key: 'limit', label: 'Limit', placeholder: '50' },
      ]},
      { value: 'get_domain_rating', label: 'Domain Rating', params: [
        { key: 'target', label: 'Target Domain', placeholder: 'example.com' },
      ]},
      { value: 'get_keywords', label: 'Organic Keywords', params: [
        { key: 'target', label: 'Target Domain', placeholder: 'example.com' },
        { key: 'country', label: 'Country', placeholder: 'us' },
        { key: 'limit', label: 'Limit', placeholder: '50' },
      ]},
      { value: 'get_competitors', label: 'Competitors', params: [
        { key: 'target', label: 'Target Domain', placeholder: 'example.com' },
        { key: 'country', label: 'Country', placeholder: 'us' },
        { key: 'limit', label: 'Limit', placeholder: '20' },
      ]},
    ],
  },
  'semrush-connector': {
    label: 'SEMrush',
    color: '#FF622D',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'your-semrush-api-key' },
    ],
    actions: [
      { value: 'domain_overview', label: 'Domain Overview', params: [
        { key: 'domain', label: 'Domain', placeholder: 'example.com' },
        { key: 'database', label: 'Database', placeholder: 'us | uk | de | fr...' },
      ]},
      { value: 'keyword_research', label: 'Keyword Research', params: [
        { key: 'keyword', label: 'Keyword', placeholder: 'best seo tools' },
        { key: 'database', label: 'Database', placeholder: 'us' },
      ]},
      { value: 'backlink_audit', label: 'Backlink Audit', params: [
        { key: 'domain', label: 'Domain', placeholder: 'example.com' },
      ]},
      { value: 'position_tracking', label: 'Position Tracking', params: [
        { key: 'domain', label: 'Domain', placeholder: 'example.com' },
        { key: 'database', label: 'Database', placeholder: 'us' },
        { key: 'limit', label: 'Limit', placeholder: '50' },
      ]},
    ],
  },
}

// ---- Props ----

interface AdvancedSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeId: string
  initialSettings: AdvancedSettings
  pluginName: string | null
  pluginId: string | null
  activeCustomSkills?: string[]
  /** User's jurisdiction — filters custom skills by region */
  jurisdiction?: string | null
  /** Native connector config (GitHub, Slack, etc.) */
  initialConnectorConfig?: ConnectorConfig
  /** Knowledge Base retrieval config */
  initialKBConfig?: KBRetrievalConfig
  /** Logic configuration (LOGIC.md spec) */
  initialLogicConfig?: LogicSpec
  /**
   * When 'logic', the dialog scrolls to the Logic Configuration section on open.
   * Defaults to 'general' (no scroll — dialog opens at the top).
   */
  scrollToSection?: 'general' | 'logic'
}

// ---- WhatsApp QR Component ----
function WhatsAppQRAuth({ sessionId }: { sessionId: string }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'qr' | 'connected' | 'error'>('idle')
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!sessionId) return
    const check = async () => {
      try {
        const res = await fetch('/api/whatsapp/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'status', sessionId })
        })
        const data = await res.json()
        if (data.status === 'connected') {
          setStatus('connected')
          setMessage('WhatsApp connected successfully!')
        } else if (data.status === 'qr') {
          setStatus('qr')
          setQrDataUrl(data.qrDataUrl)
          setMessage('Scan QR code to link device')
        }
      } catch { /* ignore */ }
    }
    check()
    const interval = setInterval(check, 5000)
    return () => clearInterval(interval)
  }, [sessionId])

  const linkDevice = async () => {
    if (!sessionId) return
    setStatus('loading')
    setMessage('Generating QR code...')
    try {
      const res = await fetch('/api/whatsapp/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'link', sessionId })
      })
      const data = await res.json()
      if (data.status === 'qr') {
        setStatus('qr')
        setQrDataUrl(data.qrDataUrl)
        setMessage(data.message)
      } else if (data.status === 'connected') {
        setStatus('connected')
        setMessage(data.message)
      } else {
        setStatus('error')
        setMessage(data.error || data.message || 'Failed to start session')
      }
    } catch (err: unknown) {
      setStatus('error')
      setMessage(err instanceof Error ? err.message : 'Failed to connect')
    }
  }

  const disconnectDevice = async () => {
    if (!sessionId) return
    setStatus('loading')
    try {
      await fetch('/api/whatsapp/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disconnect', sessionId, delete: true })
      })
      setStatus('idle')
      setQrDataUrl(null)
      setMessage('Session disconnected.')
    } catch { /* ignore */ }
  }

  if (!sessionId) return null

  return (
    <div className="space-y-3 rounded-md border border-border p-3 mt-4">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-semibold flex items-center gap-1.5">
          <Plug className="size-4 text-[#25D366]" /> Personal Account Linking
        </Label>
        {status === 'connected' ? (
          <Button size="sm" variant="destructive" onClick={disconnectDevice} className="h-7 text-xs">
            Disconnect
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={linkDevice} disabled={status === 'loading'} className="h-7 text-xs">
            {status === 'loading' ? <Loader2 className="size-3 animate-spin mr-1" /> : 'Link Device'}
          </Button>
        )}
      </div>
      
      {status === 'qr' && qrDataUrl && (
        <div className="flex flex-col items-center justify-center p-4 bg-white rounded-md border border-border">
          {/* Plain img is intentional: qrDataUrl is a data: URL, next/image adds nothing */}
          <img src={qrDataUrl} alt="WhatsApp QR Code" className="w-48 h-48" />
          <p className="text-xs text-center mt-3 text-slate-800 font-medium">{message}</p>
          <p className="text-[10px] text-center mt-1 text-slate-500">Open WhatsApp &gt; Linked Devices &gt; Link a Device</p>
        </div>
      )}
      
      {status === 'connected' && (
        <div className="flex items-center gap-2 p-3 bg-green-500/10 text-green-500 rounded-md border border-green-500/20 text-xs">
          <CheckCircle className="size-4 shrink-0" />
          <span className="font-medium">Device Linked Successfully</span>
        </div>
      )}

      {status === 'error' && (
        <div className="flex items-center gap-2 p-3 bg-red-500/10 text-red-500 rounded-md border border-red-500/20 text-xs">
          <AlertCircle className="size-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </div>
  )
}

// ---- Component ----

export function AdvancedSettingsDialog({
  open,
  onOpenChange,
  nodeId,
  initialSettings,
  pluginName,
  pluginId,
  activeCustomSkills: initialCustomSkills,
  jurisdiction,
  initialConnectorConfig,
  initialKBConfig,
  initialLogicConfig,
  scrollToSection = 'general',
}: AdvancedSettingsDialogProps) {
  // Ref for scroll-to-logic behaviour when badge is clicked
  const logicSectionRef = useRef<HTMLElement | null>(null)
  const isKnowledgeBase = pluginId === 'knowledge-base'
  const connectorMeta = pluginId ? CONNECTOR_META[pluginId] : null
  const isConnector = !!connectorMeta
  // Connectors are pass-through (no LLM) — hide temperature, maxTokens, systemPrompt, skills
  const isConnectorNode = !!pluginId && CONNECTOR_IDS.includes(pluginId)

  const [settings, setSettings] = useState<AdvancedSettings>(initialSettings)
  const [customSkills, setCustomSkills] = useState<string[]>(initialCustomSkills ?? [])
  const [connectorConfig, setConnectorConfig] = useState<ConnectorConfig>(initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG)
  const [kbConfig, setKbConfig] = useState<KBRetrievalConfig>(initialKBConfig ?? DEFAULT_KB_CONFIG)
  const [logicConfig, setLogicConfig] = useState<LogicSpec | undefined>(initialLogicConfig)
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [testMessage, setTestMessage] = useState('')

  // Knowledge Base state
  const [knowledgeBases, setKnowledgeBases] = useState<Array<{ id: string; name: string; chunkCount: number }>>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [newKbName, setNewKbName] = useState('')
  const [ingestFile, setIngestFile] = useState<File | null>(null)
  const [ingestStatus, setIngestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [ingestMessage, setIngestMessage] = useState('')

  // Derived: currently selected action's metadata
  const selectedAction = connectorMeta?.actions.find((a) => a.value === connectorConfig.action) ?? null

  // Sync local state when dialog opens. Guarded to the closed-to-open
  // transition only: logicConfig auto-commits to the node on every change,
  // which mutates initialLogicConfig while the dialog is open; re-running the
  // sync then would wipe every other unsaved field (temperature, skills,
  // connector auth) mid-edit.
  const wasOpen = useRef(false)
  useEffect(() => {
    const justOpened = open && !wasOpen.current
    wasOpen.current = open
    if (justOpened) {
      setSettings(initialSettings)
      setCustomSkills(initialCustomSkills ?? [])
      setConnectorConfig(initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG)
      setKbConfig(initialKBConfig ?? DEFAULT_KB_CONFIG)
      setLogicConfig(initialLogicConfig)
      setTestStatus('idle')
      setTestMessage('')
      setIngestStatus('idle')
      setIngestMessage('')
      setIngestFile(null)
      setNewKbName('')

      // Fetch knowledge bases when KB node opens
      if (pluginId === 'knowledge-base') {
        fetchKnowledgeBases()
      }

      // WhatsApp: auto-default to dedicated mode with a session ID so QR shows immediately
      if (pluginId === 'whatsapp') {
        const existing = initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG
        if (!existing.auth.number_type) {
          setConnectorConfig((c) => ({
            ...c,
            auth: {
              ...c.auth,
              number_type: 'dedicated',
              session_id: c.auth.session_id || `session-${Date.now()}`,
            },
          }))
        }
      }
    }
  }, [open, initialSettings, initialCustomSkills, initialConnectorConfig, initialKBConfig, initialLogicConfig, pluginId])

  // Scroll to Logic Configuration section when dialog opens via badge click
  useEffect(() => {
    if (!open || scrollToSection !== 'logic') return
    // The section renders after state sync; a short rAF ensures the DOM is painted
    const id = requestAnimationFrame(() => {
      logicSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(id)
  }, [open, scrollToSection])

  async function fetchKnowledgeBases() {
    setKbLoading(true)
    try {
      const res = await fetch('/api/knowledge-bases')
      const data = await res.json()
      setKnowledgeBases(data.bases ?? [])
    } catch {
      setKnowledgeBases([])
    } finally {
      setKbLoading(false)
    }
  }

  async function handleCreateKB() {
    if (!newKbName.trim()) return
    try {
      const res = await fetch('/api/knowledge-bases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKbName.trim() }),
      })
      const data = await res.json()
      if (data.knowledgeBase) {
        setKnowledgeBases((prev) => [...prev, data.knowledgeBase])
        setKbConfig((c) => ({ ...c, knowledgeBaseId: data.knowledgeBase.id }))
        setNewKbName('')
      }
    } catch {
      // Non-fatal
    }
  }

  async function handleIngest() {
    if (!ingestFile || !kbConfig.knowledgeBaseId) return
    setIngestStatus('loading')
    setIngestMessage('')
    try {
      const formData = new FormData()
      formData.append('file', ingestFile)
      const res = await fetch(`/api/knowledge-bases/${kbConfig.knowledgeBaseId}/documents`, {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (res.ok) {
        setIngestStatus('success')
        setIngestMessage(`File queued for ingestion (id: ${data.documentId})`)
        setIngestFile(null)
        fetchKnowledgeBases() // refresh counts
      } else {
        setIngestStatus('error')
        setIngestMessage(data.error ?? 'Ingestion failed')
      }
    } catch (err) {
      setIngestStatus('error')
      setIngestMessage(getErrorMessage(err) || 'Ingestion failed')
    }
  }

  function patch(partial: Partial<AdvancedSettings>) {
    setSettings((s) => ({ ...s, ...partial }))
  }

  async function handleTestConnector() {
    if (!pluginId) return
    setTestStatus('loading')
    setTestMessage('')
    try {
      const res = await fetch('/api/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluginId, auth: connectorConfig.auth }),
      })
      const data = await res.json()
      setTestStatus(data.ok ? 'success' : 'error')
      setTestMessage(data.message || (data.ok ? 'Connected' : 'Failed'))
    } catch (err) {
      setTestStatus('error')
      setTestMessage(getErrorMessage(err) || 'Test failed')
    }
  }

  function handleSave() {
    const store = useCanvasStore.getState()

    // Save settings + custom skills + integration configs to node data
    store.updateNodeData(nodeId, {
      advancedSettings: settings,
      activeCustomSkills: customSkills,
      ...(isConnector ? { connectorConfig } : {}),
      ...(isKnowledgeBase ? { kbConfig } : {}),
      ...(!isConnectorNode && logicConfig ? { logicConfig } : {}),
    })

    // Sync look-ahead to all outgoing edges from this node
    const outgoingEdges = store.edges.filter((e) => e.source === nodeId)
    for (const edge of outgoingEdges) {
      store.updateEdgeData(edge.id, {
        filterEnabled: settings.lookAheadEnabled,
        filterInstruction: settings.lookAheadInstruction || null,
      })
    }

    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Advanced Settings</DialogTitle>
          <DialogDescription>
            Configure{' '}
            <span className="font-medium text-foreground">
              {pluginName || 'this node'}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* ---- Connector Config Section (shown for native connectors) ---- */}
          {isConnector && connectorMeta && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Plug className="size-3" style={{ color: connectorMeta.color }} />
                  {connectorMeta.label} Connector
                </h4>

                {/* Auth Fields */}
                {connectorMeta.authFields.map((field) => {
                  // WhatsApp number_type: render as toggle buttons
                  if (pluginId === 'whatsapp' && field.key === 'number_type') {
                    const numType = connectorConfig.auth.number_type || 'dedicated'
                    return (
                      <div key={field.key} className="space-y-2">
                        <Label className="text-sm">{field.label}</Label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const sessionId = connectorConfig.auth.session_id || `session-${Date.now()}`
                              setConnectorConfig((c) => ({
                                ...c,
                                auth: { ...c.auth, number_type: 'personal', session_id: sessionId },
                              }))
                            }}
                            className={`flex-1 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                              numType === 'personal'
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            📱 Personal Number
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const sessionId = connectorConfig.auth.session_id || `session-${Date.now()}`
                              setConnectorConfig((c) => ({
                                ...c,
                                auth: { ...c.auth, number_type: 'dedicated', session_id: sessionId },
                              }))
                            }}
                            className={`flex-1 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                              numType === 'dedicated'
                                ? 'bg-blue-500/20 border-blue-500 text-blue-400'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            📲 Dedicated Number
                          </button>
                        </div>
                        {numType === 'personal' && (
                          <p className="text-[10px] text-amber-400/80 leading-tight">
                            ⚠️ You can&apos;t message yourself on your own number. Install WhatsApp Business on your phone alongside WhatsApp to get a second number on the same device, or use a separate SIM/eSIM.
                          </p>
                        )}
                        {numType === 'dedicated' && (
                          <p className="text-[10px] text-emerald-400/60 leading-tight">
                            ✓ Recommended — use a second number so you can message the agent from your personal WhatsApp.
                          </p>
                        )}
                      </div>
                    )
                  }

                  // WhatsApp session_id: hide the raw field (it's auto-managed)
                  if (pluginId === 'whatsapp' && field.key === 'session_id') return null

                  return (
                    <div key={field.key} className="space-y-1.5">
                      <Label className="text-sm">{field.label}</Label>
                      {field.type === 'textarea' ? (
                        <Textarea
                          value={connectorConfig.auth[field.key] ?? ''}
                          onChange={(e) =>
                            setConnectorConfig((c) => ({
                              ...c,
                              auth: { ...c.auth, [field.key]: e.target.value },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="min-h-[80px] text-xs font-mono resize-y"
                          rows={4}
                        />
                      ) : (
                        <Input
                          type={field.type}
                          value={connectorConfig.auth[field.key] ?? ''}
                          onChange={(e) =>
                            setConnectorConfig((c) => ({
                              ...c,
                              auth: { ...c.auth, [field.key]: e.target.value },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="h-8 text-xs font-mono"
                        />
                      )}
                    </div>
                  )
                })}

                {/* WhatsApp QR Auth — both modes use Baileys QR */}
                {pluginId === 'whatsapp' && connectorConfig.auth.session_id && (
                  <WhatsAppQRAuth sessionId={connectorConfig.auth.session_id} />
                )}

                {/* Action Selector */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Action</Label>
                  <Select
                    value={connectorConfig.action || undefined}
                    onValueChange={(action) =>
                      setConnectorConfig((c) => ({ ...c, action, params: {} }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select action…" />
                    </SelectTrigger>
                    <SelectContent>
                      {connectorMeta.actions.map((a) => (
                        <SelectItem key={a.value} value={a.value} className="text-xs">
                          {a.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Dynamic Params for selected action */}
                {selectedAction && selectedAction.params.map((param) => (
                  <div key={param.key} className="space-y-1.5">
                    <Label className="text-sm">{param.label}</Label>
                    <Input
                      value={connectorConfig.params[param.key] ?? ''}
                      onChange={(e) =>
                        setConnectorConfig((c) => ({
                          ...c,
                          params: { ...c.params, [param.key]: e.target.value },
                        }))
                      }
                      placeholder={param.placeholder}
                      className="h-8 text-xs"
                    />
                  </div>
                ))}

                <p className="text-[10px] text-muted-foreground">
                  Upstream node output is automatically used as the content/body field.
                </p>

                {/* Test Connection Button */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleTestConnector}
                    disabled={Object.values(connectorConfig.auth).every((v) => !v) || testStatus === 'loading'}
                    className="text-xs"
                  >
                    {testStatus === 'loading' ? (
                      <Loader2 className="size-3 animate-spin mr-1" />
                    ) : (
                      <Plug className="size-3 mr-1" style={{ color: connectorMeta.color }} />
                    )}
                    Test Connection
                  </Button>
                  {testStatus === 'success' && (
                    <span className="flex items-center gap-1 text-xs text-green-400">
                      <CheckCircle className="size-3" /> {testMessage}
                    </span>
                  )}
                  {testStatus === 'error' && (
                    <span className="flex items-center gap-1 text-xs text-red-400">
                      <AlertCircle className="size-3" /> {testMessage}
                    </span>
                  )}
                </div>
              </section>

              <hr className="border-border" />
            </>
          )}

          {/* ---- Knowledge Base Config Section ---- */}
          {isKnowledgeBase && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Database className="size-3 text-cyan-400" />
                  Knowledge Base
                </h4>

                {/* KB Selector */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Select Knowledge Base</Label>
                  {kbLoading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" /> Loading...
                    </div>
                  ) : (
                    <Select
                      value={kbConfig.knowledgeBaseId || undefined}
                      onValueChange={(id) => setKbConfig((c) => ({ ...c, knowledgeBaseId: id }))}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select a knowledge base..." />
                      </SelectTrigger>
                      <SelectContent>
                        {knowledgeBases.map((kb) => (
                          <SelectItem key={kb.id} value={kb.id} className="text-xs">
                            {kb.name} ({kb.chunkCount} chunks)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* Create New KB */}
                <div className="flex gap-1.5">
                  <Input
                    value={newKbName}
                    onChange={(e) => setNewKbName(e.target.value)}
                    placeholder="New knowledge base name"
                    className="h-8 text-xs flex-1"
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateKB()}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCreateKB}
                    disabled={!newKbName.trim()}
                    className="text-xs shrink-0"
                  >
                    <Plus className="size-3 mr-1" /> Create
                  </Button>
                </div>

                {/* Ingest Documents */}
                {kbConfig.knowledgeBaseId && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <Label className="text-sm flex items-center gap-1.5">
                      <Upload className="size-3" /> Ingest Document
                    </Label>
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,.mdx,.csv,.json,.log,.yml,.yaml,.xml,.html"
                      onChange={(e) => setIngestFile(e.target.files?.[0] ?? null)}
                      className="text-xs file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:bg-muted file:text-muted-foreground"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleIngest}
                        disabled={!ingestFile || ingestStatus === 'loading'}
                        className="text-xs"
                      >
                        {ingestStatus === 'loading' ? (
                          <Loader2 className="size-3 animate-spin mr-1" />
                        ) : (
                          <Upload className="size-3 mr-1" />
                        )}
                        Upload & Embed
                      </Button>
                      {ingestStatus === 'success' && (
                        <span className="flex items-center gap-1 text-xs text-green-400">
                          <CheckCircle className="size-3" /> {ingestMessage}
                        </span>
                      )}
                      {ingestStatus === 'error' && (
                        <span className="flex items-center gap-1 text-xs text-red-400">
                          <AlertCircle className="size-3" /> {ingestMessage}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Retrieval Settings */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Top-K Chunks</Label>
                    <span className="text-xs tabular-nums text-muted-foreground">{kbConfig.topK}</span>
                  </div>
                  <Slider
                    value={[kbConfig.topK]}
                    onValueChange={([v]) => setKbConfig((c) => ({ ...c, topK: v }))}
                    min={1}
                    max={10}
                    step={1}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Similarity Threshold</Label>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {kbConfig.similarityThreshold.toFixed(2)}
                    </span>
                  </div>
                  <Slider
                    value={[kbConfig.similarityThreshold]}
                    onValueChange={([v]) => setKbConfig((c) => ({ ...c, similarityThreshold: v }))}
                    min={0}
                    max={1}
                    step={0.05}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm">Context Position</Label>
                  <Select
                    value={kbConfig.contextPosition}
                    onValueChange={(v) => setKbConfig((c) => ({ ...c, contextPosition: v as 'before' | 'after' | 'replace' }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="before" className="text-xs">Before input (prepend)</SelectItem>
                      <SelectItem value="after" className="text-xs">After input (append)</SelectItem>
                      <SelectItem value="replace" className="text-xs">Replace input</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm">On Retrieval Failure</Label>
                  <Select
                    value={kbConfig.onFailure ?? DEFAULT_NODE_FAILURE_POLICY}
                    onValueChange={(v) =>
                      setKbConfig((c) => ({ ...c, onFailure: v as NodeFailurePolicy }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="halt" className="text-xs">Stop the run (default)</SelectItem>
                      <SelectItem value="continue" className="text-xs">Continue without context</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    {(kbConfig.onFailure ?? DEFAULT_NODE_FAILURE_POLICY) === 'halt'
                      ? 'A retrieval failure stops the run and is attributed to this node, matching connector behaviour.'
                      : 'Downstream specialists will run with no retrieved context, so the run can finish with ungrounded output.'}
                  </p>
                </div>
              </section>

              <hr className="border-border" />
            </>
          )}

          {/* ---- Specialist-only sections (hidden for connectors) ---- */}
          {!isConnectorNode && (
            <>
              {/* ---- Look-Ahead Section ---- */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Look-Ahead Filter
                </h4>
                <div className="flex items-center justify-between">
                  <Label htmlFor="lookahead-toggle" className="text-sm">
                    Enable outgoing look-ahead
                  </Label>
                  <Switch
                    id="lookahead-toggle"
                    size="sm"
                    checked={settings.lookAheadEnabled}
                    onCheckedChange={(checked) =>
                      patch({ lookAheadEnabled: checked === true })
                    }
                  />
                </div>
                {settings.lookAheadEnabled && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">
                      Filter instruction
                    </Label>
                    <Textarea
                      value={settings.lookAheadInstruction}
                      onChange={(e) =>
                        patch({ lookAheadInstruction: e.target.value })
                      }
                      placeholder="e.g., Extract only email addresses and names"
                      className="min-h-[60px] text-xs resize-y"
                      rows={3}
                    />
                  </div>
                )}
              </section>

              <hr className="border-border" />

              {/* ---- LLM Configuration Section ---- */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  LLM Configuration
                </h4>

                {/* Temperature */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Temperature</Label>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {settings.temperature.toFixed(2)}
                    </span>
                  </div>
                  <Slider
                    value={[settings.temperature]}
                    onValueChange={([v]) => patch({ temperature: v })}
                    min={0}
                    max={2}
                    step={0.05}
                  />
                </div>

                {/* Max Tokens */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Max Tokens</Label>
                  <Input
                    type="number"
                    value={settings.maxTokens}
                    onChange={(e) =>
                      patch({
                        maxTokens: Math.max(1, parseInt(e.target.value) || 1),
                      })
                    }
                    min={1}
                    max={128000}
                    className="h-8 text-xs"
                  />
                </div>

                {/* System Prompt */}
                <div className="space-y-1.5">
                  <Label className="text-sm">System Prompt</Label>
                  <Textarea
                    value={settings.systemPrompt}
                    onChange={(e) => patch({ systemPrompt: e.target.value })}
                    placeholder="Optional system prompt override for this node..."
                    className="min-h-[60px] text-xs resize-y"
                    rows={3}
                  />
                </div>
              </section>

              <hr className="border-border" />

              {/* ---- Logic Configuration Section ---- */}
              <section ref={logicSectionRef} className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Brain className="size-3 text-violet-400" />
                  Logic Configuration
                </h4>
                <LogicTab
                  nodeId={nodeId}
                  logicConfig={logicConfig}
                  onConfigChange={(cfg) => {
                    setLogicConfig(cfg)
                    // Auto-commit logicConfig to the store so the node badge
                    // reflects edits immediately and Cancel/close-without-Save
                    // does not discard loaded examples. Other fields (settings,
                    // skills, connector/kb) still require Save.
                    if (!isConnectorNode) {
                      useCanvasStore.getState().updateNodeData(nodeId, { logicConfig: cfg })
                    }
                  }}
                />
              </section>

              <hr className="border-border" />

              {/* ---- Custom Skills — Modifier Injection Stack ---- */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Custom Skills
                </h4>
                <CustomSkillSelector
                  pluginId={pluginId}
                  activeSkillIds={customSkills}
                  onChange={setCustomSkills}
                  jurisdiction={jurisdiction}
                />
              </section>

              {/* ---- Community / Git Section (Coming Soon) ---- */}
              <section className="space-y-3 opacity-50">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Community
                  </h4>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Coming soon
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-dashed border-border p-3">
                  <GitBranch className="size-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Connect Git repos or browse open community skill libraries.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-dashed border-border p-3">
                  <Lock className="size-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Private skill marketplace with team sharing and access control.
                  </p>
                </div>
              </section>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
