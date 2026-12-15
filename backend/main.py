import logging
import os
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

# Resolve root RAG_PROJECT directory and make existing RAG modules importable
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Ensure relative paths like "vector_db" resolve to PROJECT_ROOT even if started from backend/
if not Path("vector_db").is_dir() and (PROJECT_ROOT / "vector_db").is_dir():
    os.chdir(PROJECT_ROOT)

# Load environment variables from root .env without exposing secrets
load_dotenv(PROJECT_ROOT / ".env")

from create_embeddings import create_embeddings_and_index  # noqa: E402
from retriever import (  # noqa: E402
    COLLECTION_NAME,
    DEFAULT_TOP_K,
    EMBEDDING_MODEL_NAME,
    get_chroma_collection,
)
from rag_pipeline import (  # noqa: E402
    DEFAULT_LLM_MODEL,
    contains_html,
    create_gemini_client,
    generate_grounded_answer,
    sanitize_error_text,
    summarize_safe_log_message,
)
from backend.youtube_service import (  # noqa: E402
    get_youtube_video_details,
    is_youtube_api_configured,
    sanitize_youtube_text,
    search_youtube_videos,
)
from backend.import_service import (  # noqa: E402
    get_import_history,
    get_imported_stats,
    get_job_status,
    start_import_job,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("learnsphere.backend")

EMBEDDING_DIMENSION = 384
_gemini_client = None
_vector_db_lock = threading.Lock()


def get_allowed_origins() -> list[str]:
    """Build CORS origin list from ALLOWED_ORIGINS env var plus local dev origins."""
    defaults = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    raw_env = (os.getenv("ALLOWED_ORIGINS") or "").strip()
    extra = [item.strip().rstrip("/") for item in raw_env.split(",") if item.strip()]
    merged = []
    for origin in defaults + extra:
        if origin not in merged:
            merged.append(origin)
    return merged


def ensure_vector_db_ready() -> None:
    """Ensure ChromaDB is populated on fresh cloud deployments without modifying existing DBs."""
    with _vector_db_lock:
        vector_db_path = PROJECT_ROOT / "vector_db"
        try:
            if vector_db_path.is_dir():
                collection = get_chroma_collection()
                count = collection.count()
                if count > 0:
                    logger.info("ChromaDB ready with %d existing indexed records.", count)
                    return
        except Exception as error:
            logger.warning("ChromaDB not initialized yet (%s). Checking chunks/...", error)

        if (PROJECT_ROOT / "chunks").is_dir():
            logger.info("Building ChromaDB index from chunks/ for production startup...")
            create_embeddings_and_index()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Initialize in background so /health responds immediately on cloud cold starts
    threading.Thread(target=ensure_vector_db_ready, daemon=True).start()
    yield


app = FastAPI(
    title="LearnSphere AI – Video Knowledge Assistant API",
    description="FastAPI backend integrating the React frontend with ChromaDB, Gemini RAG, and YouTube discovery.",
    version="1.1.0",
    lifespan=lifespan,
)

# Configure CORS for local React dev servers and deployed Vercel frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_origin_regex=os.getenv("ALLOWED_ORIGIN_REGEX") or r"https://learnsphere-ai.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    question: str = Field(..., description="Question to ask against the video transcripts.")
    top_k: int = Field(
        default=DEFAULT_TOP_K,
        ge=1,
        le=10,
        description="Number of transcript chunks to retrieve (1 to 10).",
    )

    @field_validator("question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Question cannot be empty.")
        if len(cleaned) > 2000:
            raise ValueError("Question must be 2000 characters or fewer.")
        return cleaned


class ChatResponse(BaseModel):
    question: str
    answer: str
    sources: list[str]
    model: str
    retrieved_count: int


def get_or_create_gemini_client():
    """Lazily initialize the Gemini client on first chat request (not at startup)."""
    global _gemini_client
    if _gemini_client is None:
        _gemini_client = create_gemini_client()
    return _gemini_client


def count_files_with_extension(folder_path: Path, extension: str) -> int:
    """Count files inside a directory matching the given extension."""
    if not folder_path.is_dir():
        return 0
    return sum(
        1
        for item in folder_path.iterdir()
        if item.is_file() and item.suffix.lower() == extension.lower()
    )


def count_original_video_sources(videos_folder: Path) -> int:
    """Count original video files inside videos/ (excluding any audio files)."""
    video_exts = {".mp4", ".webm", ".mkv", ".mov"}
    if not videos_folder.is_dir():
        return 0
    return sum(
        1
        for item in videos_folder.iterdir()
        if item.is_file() and item.suffix.lower() in video_exts
    )


def to_user_safe_error(error: Exception) -> str:
    """Return a clean, non-sensitive message without HTML, stack traces, or keys."""
    safe_text = sanitize_youtube_text(sanitize_error_text(error))
    if (
        not safe_text
        or contains_html(safe_text)
        or "traceback" in safe_text.lower()
        or len(safe_text) > 220
    ):
        return "The AI service is temporarily unavailable. Please try again in a moment."
    return safe_text


@app.get("/")
def root():
    """Return basic API metadata."""
    return {
        "app": "LearnSphere AI – Video Knowledge Assistant",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health")
@app.get("/api/health")
def health_check():
    """Verify FastAPI, ChromaDB availability, and API key presence without calling external APIs."""
    chroma_ok = False
    chroma_records = 0
    chroma_error = None

    try:
        collection = get_chroma_collection()
        chroma_records = collection.count()
        chroma_ok = True
    except Exception as error:
        chroma_error = sanitize_error_text(error)

    gemini_key_configured = bool(
        (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    )

    payload = {
        "status": "ok" if chroma_ok and gemini_key_configured else "degraded",
        "chromadb_connected": chroma_ok,
        "chromadb_records": chroma_records,
        "gemini_key_configured": gemini_key_configured,
        "youtube_api_configured": is_youtube_api_configured(),
        "llm_model": DEFAULT_LLM_MODEL,
    }
    if chroma_error:
        payload["chromadb_error"] = chroma_error
    return payload


@app.get("/api/stats")
def get_stats():
    """Return real knowledge base statistics from ChromaDB and project folders."""
    try:
        collection = get_chroma_collection()
        indexed_records = collection.count()
        meta_result = collection.get(include=["metadatas"]) or {}
        metadatas = meta_result.get("metadatas") or []
    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail=f"ChromaDB unavailable: {sanitize_error_text(error)}",
        ) from error

    base_transcripts = count_files_with_extension(PROJECT_ROOT / "transcripts", ".txt")
    base_chunks = count_files_with_extension(PROJECT_ROOT / "chunks", ".json")
    imported_chunks = count_files_with_extension(PROJECT_ROOT / "imports" / "chunks", ".json")
    imported_stats = get_imported_stats(PROJECT_ROOT)

    distinct_sources = {
        (meta or {}).get("source_file")
        for meta in metadatas
        if (meta or {}).get("source_file")
    }
    original_videos = count_original_video_sources(PROJECT_ROOT / "videos")

    return {
        "total_transcripts": base_transcripts + imported_stats["newly_imported_transcripts"],
        "newly_imported_transcripts": imported_stats["newly_imported_transcripts"],
        "total_chunks": base_chunks + imported_chunks,
        "indexed_records": indexed_records,
        "total_video_sources": max(original_videos + imported_stats["imported_video_ids_count"], len(distinct_sources)),
        "collection_name": COLLECTION_NAME,
        "embedding_model": EMBEDDING_MODEL_NAME,
        "embedding_dimension": EMBEDDING_DIMENSION,
        "llm_model": DEFAULT_LLM_MODEL,
        "youtube_api_configured": is_youtube_api_configured(),
    }


@app.post("/api/chat", response_model=ChatResponse)
def chat_endpoint(payload: ChatRequest):
    """Answer a user question using the existing Retriever + Gemini RAG pipeline."""
    try:
        client = get_or_create_gemini_client()
        result = generate_grounded_answer(
            question=payload.question,
            top_k=payload.top_k,
            model_name=DEFAULT_LLM_MODEL,
            client=client,
        )
    except ValueError as error:
        logger.warning("Chat validation error: %s", summarize_safe_log_message(error))
        raise HTTPException(
            status_code=400,
            detail=to_user_safe_error(error),
        ) from error
    except (FileNotFoundError, RuntimeError) as error:
        logger.error("Chat service error: %s", summarize_safe_log_message(error))
        raise HTTPException(
            status_code=503,
            detail=to_user_safe_error(error),
        ) from error
    except Exception as error:
        logger.error(
            "Unexpected chat error (%s): %s",
            type(error).__name__,
            summarize_safe_log_message(error),
        )
        raise HTTPException(
            status_code=500,
            detail="The AI service is temporarily unavailable. Please try again in a moment.",
        ) from error

    return ChatResponse(
        question=payload.question,
        answer=result["answer"],
        sources=result["sources"],
        model=DEFAULT_LLM_MODEL,
        retrieved_count=len(result.get("chunks", [])),
    )


@app.get("/api/youtube/search")
def youtube_search_endpoint(
    q: str = Query(..., description="Educational topic search query."),
    max_results: int = Query(default=9, ge=1, le=25),
    page_token: str | None = Query(default=None),
):
    """Search YouTube videos via the official YouTube Data API v3."""
    try:
        return search_youtube_videos(
            query=q,
            max_results=max_results,
            page_token=page_token,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=to_user_safe_error(error)) from error
    except PermissionError as error:
        raise HTTPException(status_code=503, detail=to_user_safe_error(error)) from error
    except (TimeoutError, ConnectionError, RuntimeError) as error:
        raise HTTPException(status_code=503, detail=to_user_safe_error(error)) from error


@app.get("/api/youtube/video/{video_id}")
def youtube_video_details_endpoint(video_id: str):
    """Fetch official metadata and lawful import options for a selected YouTube video."""
    try:
        return get_youtube_video_details(video_id)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=to_user_safe_error(error)) from error
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=to_user_safe_error(error)) from error
    except PermissionError as error:
        raise HTTPException(status_code=503, detail=to_user_safe_error(error)) from error
    except (TimeoutError, ConnectionError, RuntimeError) as error:
        raise HTTPException(status_code=503, detail=to_user_safe_error(error)) from error


@app.post("/api/import/upload")
async def import_knowledge_endpoint(
    file: UploadFile | None = File(default=None),
    transcript_text: str | None = Form(default=None),
    video_id: str | None = Form(default=None),
    video_title: str | None = Form(default=None),
    channel_name: str | None = Form(default=None),
    source_type: str | None = Form(default=None),
    authorized_confirmed: bool = Form(default=False),
):
    """Start a background import job for authorized media or transcript content."""
    if not authorized_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Please confirm that you own or are authorized to process this content.",
        )

    filename = None
    file_bytes = None
    if file is not None and file.filename:
        filename = Path(file.filename).name
        file_bytes = await file.read()

    try:
        job = start_import_job(
            PROJECT_ROOT,
            filename=filename,
            file_bytes=file_bytes,
            transcript_text=transcript_text,
            video_id=video_id,
            video_title=video_title,
            channel_name=channel_name,
            source_type=source_type,
        )
        return job
    except ValueError as error:
        raise HTTPException(status_code=400, detail=to_user_safe_error(error)) from error
    except FileExistsError as error:
        raise HTTPException(status_code=409, detail=to_user_safe_error(error)) from error
    except Exception as error:
        logger.error("Failed to start import job: %s", summarize_safe_log_message(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to start the knowledge import job. Please try again.",
        ) from error


@app.get("/api/import/status/{job_id}")
def import_status_endpoint(job_id: str):
    """Poll the 7-step progress of an active or completed knowledge import job."""
    status = get_job_status(job_id)
    if not status:
        raise HTTPException(status_code=404, detail="Import job not found.")
    return status


@app.get("/api/import/history")
def import_history_endpoint():
    """Return the list of previously imported knowledge items."""
    return {"items": get_import_history(PROJECT_ROOT)}
