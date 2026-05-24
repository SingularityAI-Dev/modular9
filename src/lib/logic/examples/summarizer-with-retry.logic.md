---
spec_version: "1.0"
name: summarizer-with-retry
description: Plan summary structure, execute, validate length bounds, retry on failure.
reasoning:
  strategy: plan-execute
  max_iterations: 3
steps:
  plan:
    description: Plan the summary structure before writing.
    instructions: >
      Analyse the input text. Identify the main topic, key supporting points, and any
      critical conclusions. Outline a two- to four-section structure for the summary:
      introduction, key points, and conclusion. Keep the plan itself brief (one sentence
      per section).
  execute:
    description: Write the summary following the plan.
    needs:
      - plan
    instructions: >
      Following the structure planned in the previous step, write a prose summary.
      The summary must be between 100 and 800 characters. It must be self-contained
      and readable without the source text. Do not include section headers in the output.
      Output the summary as a single string in the `summary` field.
    verification:
      check: "output.summary.length >= 100 && output.summary.length <= 800"
      on_fail: retry
      on_fail_message: Summary length out of bounds; revise to fit the 100-800 character window.
contracts:
  outputs:
    - name: summary
      type: string
      required: true
      description: Prose summary between 100 and 800 characters.
quality_gates:
  pre_output:
    - name: length-bounded
      check: "output.summary.length >= 100 && output.summary.length <= 800"
      severity: warning
      on_fail: retry
      message: Summary violates the 100-800 character length constraint; retry with tighter editing.
---

# Summarizer with Retry

Plan-Execute strategy summarization agent. Plans the summary structure first, then
executes the writing pass. A length-bounded quality gate enforces the 100-800 character
output window and triggers a retry if violated.
