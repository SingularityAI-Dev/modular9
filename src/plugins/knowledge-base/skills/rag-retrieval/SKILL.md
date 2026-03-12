# RAG Retrieval

Retrieve relevant document chunks from a knowledge base using vector similarity search.

## What it does

This skill queries a pgvector-powered knowledge base using the upstream node's output as the search query. It embeds the query, performs cosine similarity search against stored document chunks, and returns the top-k most relevant chunks as a context block for downstream nodes.

## Configuration

- **Knowledge Base**: Select or create a knowledge base
- **Top-K Chunks**: Number of chunks to retrieve (1-10, default 5)
- **Similarity Threshold**: Minimum cosine similarity (0.0-1.0, default 0.7)
- **Context Position**: Inject before or after the upstream input

## No LLM Required

This is a retrieval-only node — it queries the vector database directly and returns matching chunks without LLM processing.
