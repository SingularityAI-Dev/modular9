---
spec_version: "1.0"
name: code-review
description: Iteratively review code, request more context when needed, produce a findings list.
reasoning:
  strategy: react
  max_iterations: 5
steps:
  review:
    description: Iteratively analyse the code diff, fetch context via tools, and produce findings.
    instructions: >
      Follow the ReAct loop. Observe the code provided. Reason about potential issues:
      correctness, security, performance, style, and maintainability. If critical context
      is missing (e.g. callers, tests, types), use tool calls to request it before
      finalising your analysis. When you have sufficient context, produce a findings array.
      Each finding must include `severity` (error|warning|info), `line` (nullable number),
      and `message` (string).
    allowed_tools:
      - read_file
      - search_symbol
    verification:
      check: "output.findings.length > 0"
      on_fail: escalate
      on_fail_message: No findings produced; escalate for human review.
contracts:
  outputs:
    - name: findings
      type: array
      required: true
      description: List of code review findings, each with severity, line, and message.
quality_gates:
  pre_output:
    - name: has-findings
      check: "output.findings.length > 0"
      severity: warning
      on_fail: escalate
      message: Review produced zero findings; escalate to human reviewer.
---

# Code Review

ReAct-strategy code review agent. Iterates through observation, reasoning, and optional
tool calls to gather context before emitting a structured list of review findings.
