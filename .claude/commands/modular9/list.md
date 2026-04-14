# /modular9:list

List all Modular9 workflows for your account.

Steps:
1. Call the `modular9_list_workflows` MCP tool (no arguments needed)
2. Present the results as a markdown table with columns: **Name**, **ID**, **Updated**
3. Format the Updated column as a relative date (e.g. "2 days ago")
4. If no workflows are found, suggest running `/modular9:templates` to browse available templates

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
