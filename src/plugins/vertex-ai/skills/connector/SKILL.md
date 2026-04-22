# Vertex AI Connector

Native integration with Google Vertex AI and Gemini API for text generation, image generation, and embeddings.

## Auth (BYOK)
Each user provides their own Gemini API key. Supports both:
- **Gemini API Key** — simplest, works with generativelanguage.googleapis.com
- **Vertex AI** — uses GCP project + region + OAuth token for full Vertex AI access

## Actions
- **generate_text**: Generate text using Gemini models (gemini-2.5-pro, gemini-2.5-flash, etc.)
- **generate_image**: Generate images using Imagen 3
- **embed_text**: Generate text embeddings using text-embedding models
- **list_models**: List available models
- **count_tokens**: Count tokens for a given prompt

## Models
- gemini-2.5-pro
- gemini-2.5-flash
- gemini-2.0-flash
- gemini-1.5-pro
- gemini-1.5-flash
- imagen-3.0-generate-002
- text-embedding-005
