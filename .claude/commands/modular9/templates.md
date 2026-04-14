# /modular9:templates

List available Modular9 workflow templates.

Steps:
1. Call the `modular9_list_templates` MCP tool (no arguments needed)
2. Present the results as a markdown table with columns: **Name**, **Description**, **Trigger**, **Plugins**
3. Format the Plugins column as a comma-separated list of plugin IDs
4. After the table, suggest: "Use `/modular9:load <template-name>` to create a workflow from a template."

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
