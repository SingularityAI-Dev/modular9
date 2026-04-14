# /modular9:packs

List Modular9 plugin packs with their grouped plugins.

Steps:
1. Call the `modular9_list_packs` MCP tool (no arguments needed)
2. For each pack, show: **Pack Name** as a heading, followed by a table of plugins with columns: **Plugin**, **Description**
3. After all packs, show a summary: total pack count and total plugin count

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
