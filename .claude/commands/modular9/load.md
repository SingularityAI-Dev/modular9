# /modular9:load

Create a new Modular9 workflow from a template.

Steps:
1. If the user did not specify a template name, first call `modular9_list_templates` and present the list, then ask which template to load
2. Call `modular9_load_template` with `templateId` set to the template slug and optionally `name` if the user specified a custom name
3. On success, present the created workflow: **Name**, **ID**, **Description**
4. Suggest: "View it at your Modular9 dashboard, or run it with `/modular9:run <name>`"

If the template is not found, list available templates and ask the user to pick one.

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
