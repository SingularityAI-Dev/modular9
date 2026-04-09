---
name: StoryForge Renderer Connector
description: Render video from script input via the StoryForge API
---

# StoryForge Renderer Connector

Native integration with the StoryForge API for rendering video from script content.

## Actions
- **render_video**: Submit a script and render it as a video via the StoryForge render pipeline

## Authentication
Requires a StoryForge API key (`sf_...`) and optionally a custom render URL.

## Configuration

| Field | Required | Description |
|-------|----------|-------------|
| `api_key` | Yes | StoryForge API key (sf_...) |
| `render_url` | No | Custom render endpoint (defaults to https://storyforge-vfm5.onrender.com) |

## Usage

The connector submits the upstream node output as the video script, polls for job completion, and returns the rendered video URL downstream.
