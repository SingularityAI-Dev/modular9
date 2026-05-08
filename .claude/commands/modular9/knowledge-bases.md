# /modular9:knowledge-bases

List all Modular9 knowledge bases for your account.

Steps:
1. Call the `modular9_list_knowledge_bases` MCP tool (no arguments needed)
2. Present the results as a markdown table with columns: **Name**, **ID**, **Documents**, **Updated**
3. Format the Updated column as a relative date (e.g. "2 days ago") based on `updatedAt`
4. Use `documentCount` for the Documents column
5. If no knowledge bases are found, suggest: "Create one at Settings → Knowledge Bases (coming in Phase 28) or via `POST /api/knowledge-bases`"

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
