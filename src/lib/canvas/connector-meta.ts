// Connector metadata for the canvas UI: display label, brand color, auth
// field definitions, and the action/param catalog each connector node offers.
//
// Lives here as a dependency-free data module (same convention as
// src/lib/execution/node-failure-policy.ts): the settings dialog and the
// specialist node are client components, so this table must not drag any
// server-only module into the browser bundle. Type-only imports are erased
// at compile time and therefore safe.
//
// Typed against CONNECTOR_PLUGIN_IDS (the connector SSOT): a connector id
// added to the registry without a metadata entry here, or vice versa, is a
// compile error, not a silent UI gap.
//
// NOTE (R2 exemption): this file is declarative data, long by design; it is
// exempt from the max-lines gate in eslint.config.mjs.
import type { ConnectorPluginId } from '@/lib/execution/connectors/types'

export interface ConnectorMeta {
  label: string
  color: string
  authFields: { key: string; label: string; type: 'text' | 'password' | 'textarea'; placeholder: string }[]
  actions: { value: string; label: string; params: { key: string; label: string; placeholder: string }[] }[]
}

// Exhaustive against the SSOT: a connector id added to CONNECTOR_PLUGIN_IDS
// without an entry here (or an entry with a typo'd key) is a compile error.
const META: Record<ConnectorPluginId, ConnectorMeta> = {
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

// String-keyed lookup view for callers that hold an arbitrary pluginId.
// Indexing an unknown id yields undefined, and the type says so.
export const CONNECTOR_META: Readonly<Record<string, ConnectorMeta | undefined>> = META
