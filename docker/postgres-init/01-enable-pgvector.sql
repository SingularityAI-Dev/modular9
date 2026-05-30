-- Enable pgvector on first boot of the local Postgres volume.
-- Runs automatically via /docker-entrypoint-initdb.d ONLY on a fresh (empty) volume.
-- Required because no Drizzle migration issues CREATE EXTENSION; migration 0003
-- (embedding vector(1536)) and 0007 (vector(1024)) fail without it on a fresh DB.
-- Neon enables this by default, so cloud is unaffected.
CREATE EXTENSION IF NOT EXISTS vector;
