# Webhook Bridge

Send workflow output to any Zapier webhook URL and receive the response for downstream processing.

## What it does

This skill bridges Vulpin workflows to Zapier's 7,000+ app integrations. When executed, it POSTs the upstream node output to a configured Zapier webhook URL and returns the response body as output for downstream nodes.

## Configuration

- **Webhook URL**: The Zapier webhook URL to call
- **HTTP Method**: POST (default) or GET
- **Include Full Context**: Send all previous node outputs, not just the immediate upstream
- **Custom Headers**: Optional key-value headers for authentication or routing
- **Timeout**: Maximum wait time in seconds (default 30)

## No LLM Required

This is a direct HTTP bridge node — it skips LLM processing entirely and calls the webhook directly.
