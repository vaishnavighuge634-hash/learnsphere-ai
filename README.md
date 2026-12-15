# LearnSphere AI – Video Knowledge Assistant

**LearnSphere AI** is a Retrieval-Augmented Generation (RAG) portfolio web application built on top of a complete educational-video knowledge pipeline. It converts course videos into searchable transcripts, indexes them in ChromaDB, and answers questions using retrieved video context with Google Gemini.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS (`frontend/`)
- **Backend:** FastAPI, Uvicorn (`backend/`)
- **RAG Engine:** Python (`retriever.py`, `rag_pipeline.py`)
- **Vector Database:** ChromaDB (`vector_db/`, collection: `rag_chunks`)
- **Embedding Model:** `all-MiniLM-L6-v2` (384 dimensions via `sentence-transformers`)
- **LLM:** Google Gemini (`gemini-3.5-flash-lite` via `google-genai`)
- **Media & Transcription Pipeline:** FFmpeg (`process_video.py`) + OpenAI Whisper (`transcribe_audio.py`) + Word Chunking (`chunk_text.py`)

## Project Structure

```text
RAG_PROJECT/
├── frontend/              # React + Vite + Tailwind CSS application
│   ├── src/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/               # FastAPI server wrapping the RAG engine
│   ├── __init__.py
│   ├── main.py
│   └── requirements.txt
├── videos/                # Original educational MP4 videos (17 videos)
├── audios/                # Extracted MP3 audio files (17 files)
├── transcripts/           # Whisper-generated text transcripts (17 files)
├── chunks/                # Overlapping JSON text chunks (17 files)
├── vector_db/             # Persistent ChromaDB vector store (17 indexed records)
├── backups/               # Saved project checkpoints
├── process_video.py       # Stage 1: Video -> MP3 conversion via FFmpeg
├── transcribe_audio.py    # Stage 2: MP3 -> Text transcription via Whisper
├── chunk_text.py          # Stage 3: Transcript -> JSON chunks
├── create_embeddings.py   # Stage 4: Chunks -> ChromaDB embeddings
├── retriever.py           # Stage 5: Semantic search over ChromaDB
├── rag_pipeline.py        # Stage 6: Grounded Gemini Q&A CLI pipeline
├── .env                   # Local secrets (excluded from Git; never commit)
├── .env.example           # Safe template for environment variables
├── .gitignore             # Excludes .env, node_modules, media, and caches
└── README.md
```

## Setup & Running Locally (Windows PowerShell)

### 1. Environment Variables

Ensure `.env` exists in `D:\RAG_PROJECT` (copied from `.env.example`) with your Gemini API key:

```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 2. Run the FastAPI Backend

From `D:\RAG_PROJECT`:

```powershell
python -m pip install -r backend\requirements.txt
uvicorn backend.main:app --reload --port 8000
```

- Health check: `http://127.0.0.1:8000/api/health`
- Interactive API docs: `http://127.0.0.1:8000/docs`

### 3. Run the React + Vite Frontend

From `D:\RAG_PROJECT\frontend`:

```powershell
cd frontend
npm install
npm run dev
```

- Frontend URL: `http://localhost:5173`

### 4. Run the Existing CLI RAG Pipeline

From `D:\RAG_PROJECT`:

```powershell
python rag_pipeline.py
```
