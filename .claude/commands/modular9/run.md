# /modular9:run

Run a Modular9 workflow by name or ID.

Steps:
1. If the user provided a workflow name (not a UUID), first call `modular9_list_workflows` to find the matching workflow ID
2. If multiple workflows match the name, list them and ask the user to pick one
3. Ask the user if they want to provide trigger input (optional text payload for the workflow)
4. Call `modular9_run_workflow` with `workflowId` set to the UUID and `triggerInput` set to the user's input (if any)
5. The response contains a `runId` — report it to the user
6. Immediately call `modular9_get_execution_status` with the `runId` to check initial status
7. If status is "pending" or "running", tell the user they can check again later with the run ID
8. If status is "complete", present the execution results including per-node outputs from nodeLogs
9. If status is "error", show the error message

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
