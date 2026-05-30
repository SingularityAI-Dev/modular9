/**
 * Single source of truth for default LLM model strings.
 *
 * Every file that needs a default model MUST import from here.
 * When a model is deprecated, change it in ONE place.
 */

export const DEFAULT_NVIDIA_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"
export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
export const DEFAULT_ANTHROPIC_MODEL = "claude-3-5-haiku-20241022"

/** Primary platform default — used as the fallback when no user/node model is set. */
export const DEFAULT_MODEL = DEFAULT_NVIDIA_MODEL

/** Summarizer model — used by the worker to generate workflow-level summaries after DAG completion (Phase 31 / WFS-02). */
export const DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"

/**
 * Composer DAG generation. Non-reasoning model: reasoning models (Nemotron,
 * deepseek) emit <think> blocks that blow the 60s greenfield timeout and corrupt
 * JSON parsing. See commit c89588c. Swapped from llama-3.3-70b after a 7-example
 * bake-off — the incumbent dropped triggers / left orphans on 4/7 and ran median
 * 57s (over the 60s timeout). qwen3-coder-480b: 7/7 completion, 6/7 clean, 3/3
 * destination connectors, median 45s.
 */
export const DEFAULT_COMPOSER_MODEL = "qwen/qwen3-coder-480b-a35b-instruct"
