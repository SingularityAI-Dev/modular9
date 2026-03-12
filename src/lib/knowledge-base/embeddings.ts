/**
 * NVIDIA NIM embedding utility for knowledge base vectors.
 *
 * Model: nvidia/nv-embedqa-e5-v5
 * Endpoint: https://integrate.api.nvidia.com/v1/embeddings
 *
 * Server-side only — uses global `fetch` (Node 18+).
 */

const NIM_ENDPOINT = "https://integrate.api.nvidia.com/v1/embeddings";
const NIM_MODEL = "nvidia/nv-embedqa-e5-v5";
const BATCH_LIMIT = 50;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Embed multiple texts (passages / document chunks) in batches.
 *
 * Returns an array of float arrays, one per input text.
 * If an individual batch fails the corresponding embeddings are returned as
 * empty arrays and a warning is logged — the call never hard-fails.
 *
 * @param texts  - Array of text strings to embed.
 * @param apiKey - NVIDIA NIM API key.
 */
export async function embedTexts(
  texts: string[],
  apiKey: string,
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const results: number[][] = new Array(texts.length).fill(null) as number[][];

  // Split into batches of BATCH_LIMIT.
  const batches = createBatches(texts, BATCH_LIMIT);

  let globalIndex = 0;

  for (const batch of batches) {
    try {
      const embeddings = await callNimApi(batch, "passage", apiKey);

      for (let i = 0; i < batch.length; i++) {
        results[globalIndex + i] = embeddings[i] ?? [];
      }
    } catch (error) {
      console.warn(
        `[embeddings] Batch starting at index ${globalIndex} failed:`,
        error instanceof Error ? error.message : error,
      );

      // Fill failed batch entries with empty arrays.
      for (let i = 0; i < batch.length; i++) {
        results[globalIndex + i] = [];
      }
    }

    globalIndex += batch.length;
  }

  return results;
}

/**
 * Embed a single query text for similarity search.
 *
 * Returns the embedding vector, or an empty array on failure.
 *
 * @param text   - The query string.
 * @param apiKey - NVIDIA NIM API key.
 */
export async function embedQuery(
  text: string,
  apiKey: string,
): Promise<number[]> {
  try {
    const embeddings = await callNimApi([text], "query", apiKey);
    return embeddings[0] ?? [];
  } catch (error) {
    console.warn(
      "[embeddings] Query embedding failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

interface NimEmbeddingResponse {
  data: Array<{
    embedding: number[];
    index: number;
  }>;
}

/**
 * Call the NVIDIA NIM embeddings API for a single batch.
 *
 * @param texts     - Array of texts (max BATCH_LIMIT).
 * @param inputType - `"passage"` for documents, `"query"` for queries.
 * @param apiKey    - NVIDIA NIM API key.
 * @returns Array of embedding vectors in the same order as the input texts.
 */
async function callNimApi(
  texts: string[],
  inputType: "passage" | "query",
  apiKey: string,
): Promise<number[][]> {
  const body = {
    model: NIM_MODEL,
    input: texts,
    input_type: inputType,
    encoding_format: "float",
  };

  const response = await fetch(NIM_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `NIM API error ${response.status} ${response.statusText}: ${errorBody}`,
    );
  }

  const json = (await response.json()) as NimEmbeddingResponse;

  if (!json.data || !Array.isArray(json.data)) {
    throw new Error(
      "NIM API returned unexpected response shape — missing data array",
    );
  }

  // The API may return results out of order; sort by `index` to align with input.
  const sorted = [...json.data].sort((a, b) => a.index - b.index);

  return sorted.map((entry) => entry.embedding);
}

/**
 * Split an array into sub-arrays of at most `size` elements.
 */
function createBatches<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}
