# Modular9 Workflow Orchestration

This skill enables natural language interaction with the Modular9 workflow engine via MCP tools.

## Available MCP Tools

| Tool | Purpose | Read-Only |
|------|---------|-----------|
| `modular9_list_workflows` | List user's workflows | Yes |
| `modular9_get_workflow` | Get workflow details by ID | Yes |
| `modular9_run_workflow` | Start a workflow execution | No |
| `modular9_get_execution_status` | Check execution status/logs | Yes |
| `modular9_list_templates` | List available templates | Yes |
| `modular9_load_template` | Create workflow from template | No |
| `modular9_list_packs` | List plugin packs (grouped) | Yes |
| `modular9_list_plugins` | List all plugins (flat) | Yes |

## Intent Mapping

When the user mentions workflows, agents, or Modular9:

- "list my workflows" / "show workflows" / "what workflows do I have" -> `modular9_list_workflows`
- "show workflow X" / "get workflow X" / "details of X" -> `modular9_get_workflow` (resolve name to ID first via list)
- "run X" / "execute X" / "start X workflow" -> `modular9_run_workflow` (resolve name to ID first)
- "check run status" / "how's the execution going" -> `modular9_get_execution_status`
- "what templates are available" / "show templates" -> `modular9_list_templates`
- "create from template X" / "load template X" -> `modular9_load_template`
- "what packs are there" / "show plugin packs" -> `modular9_list_packs`
- "list plugins" / "what plugins exist" -> `modular9_list_plugins`

## Error Handling

- **Auth failure (401/403)**: Direct the user to generate an API key at Settings > API Keys in Modular9
- **Not found (404)**: Suggest listing available items (workflows, templates) to find the correct name/ID
- **Server error (5xx)**: Report the error and suggest the user check if Modular9 is running

## Slash Commands

Available slash commands for structured access:
- `/modular9:list` — list workflows
- `/modular9:run <name>` — run a workflow
- `/modular9:templates` — browse templates
- `/modular9:load <name>` — create from template
- `/modular9:packs` — view plugin packs

## Configuration

The MCP server requires two environment variables:
- `MODULAR9_API_KEY` — API key generated from Settings > API Keys
- `MODULAR9_BASE_URL` — Modular9 instance URL (defaults to https://vulpin-modular-nine.vercel.app)
