# NotebookLM Connector

Native integration with Google NotebookLM via the unofficial notebooklm-py CLI for research automation and content generation.

## Prerequisites
- `pip install "notebooklm-py[browser]"` and `playwright install chromium`
- Run `notebooklm login` once on the server to authenticate via Google

## Actions
- **create_notebook**: Create a new notebook with a title
- **add_source**: Add a URL, PDF, or YouTube link as a source to a notebook
- **ask**: Chat with your sources — ask questions and get answers
- **generate_audio**: Generate an Audio Overview (podcast) from notebook sources
- **generate_video**: Generate a video overview from notebook sources
- **generate_quiz**: Generate a quiz from notebook sources
- **generate_flashcards**: Generate flashcards from notebook sources
- **list_notebooks**: List all notebooks in the account

## Auth
Browser-cookie based — user runs `notebooklm login` once to store session cookies. No API key needed.
