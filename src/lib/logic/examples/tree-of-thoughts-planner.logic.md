---
spec_version: "1.0"
name: tree-of-thoughts-planner
description: Explore multiple plan branches, score each, select the best.
reasoning:
  strategy: tot
  max_iterations: 6
  strategy_config:
    num_branches: 3
    beam_width: 2
steps:
  branch:
    description: Generate three distinct candidate plans for the given goal.
    instructions: >
      Generate exactly three candidate plans. Each plan should take a meaningfully
      different approach to achieving the stated goal. Summarise each plan in 2-4 sentences.
      Label them Plan A, Plan B, and Plan C.
  score:
    description: Score each candidate plan and select the best.
    needs:
      - branch
    instructions: >
      Evaluate each of the three candidate plans against the criteria: feasibility,
      completeness, and estimated effort. Assign a composite score from 0.0 to 1.0 for
      each plan. Select the plan with the highest score. Output the chosen plan text as
      `selected_plan` and its score as `score`.
    verification:
      check: "output.score >= 0.7"
      on_fail: retry
      on_fail_message: Best plan scored below 0.7; re-examine branch quality.
contracts:
  outputs:
    - name: selected_plan
      type: string
      required: true
      description: The winning plan text.
    - name: score
      type: number
      required: true
      description: Composite quality score of the selected plan (0.0 to 1.0).
quality_gates:
  pre_output:
    - name: branch-quality
      check: "output.score >= 0.7"
      severity: warning
      on_fail: retry
      message: No plan scored above 0.7; re-generate branches with broader exploration.
---

# Tree-of-Thoughts Planner

Tree-of-Thoughts strategy planning agent. Branches into three distinct candidate plans,
scores each on feasibility/completeness/effort, then selects the highest-scoring plan
for output.
