---
spec_version: "1.0"
name: classifier
description: Classify input into one of N user-defined categories with a confidence score.
reasoning:
  strategy: cot
  max_iterations: 3
steps:
  classify:
    description: Read the input, identify distinguishing signals, and map to one category.
    instructions: >
      Apply chain-of-thought reasoning. First enumerate the candidate categories from
      the input context. For each category, list evidence for and against assignment.
      Select the category with the strongest evidence. Estimate your confidence as a
      number between 0.0 and 1.0. Produce output as JSON with fields `category`
      (string) and `confidence` (number).
    verification:
      check: "output.confidence >= 0.6"
      on_fail: retry
      on_fail_message: Confidence below threshold; re-examine category signals.
contracts:
  outputs:
    - name: category
      type: string
      required: true
      description: The winning category label.
    - name: confidence
      type: number
      required: true
      description: Model's confidence in the classification (0.0 to 1.0).
quality_gates:
  pre_output:
    - name: confidence-threshold
      check: "output.confidence >= 0.6"
      severity: warning
      on_fail: retry
      message: Classification confidence is below 0.6; retry with more deliberate reasoning.
---

# Classifier

Chain-of-thought classification agent. Given an input and a list of candidate categories,
this reasoning spec guides the agent to enumerate evidence for each category, select the
best match, and express a calibrated confidence score before committing to output.
