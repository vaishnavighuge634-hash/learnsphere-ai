import hashlib
import json
import logging
import os
import re
import subprocess
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

from chunk_text import CHUNK_OVERLAP, CHUNK_SIZE, split_text_into_chunks
from retriever import get_chroma_collection, get_embedding_model

logger = logging.getLogger("learnsphere.import")

VIDEO_EXTENSIONS = {".mp4", ".webm", ".mkv", ".mov"}
AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a"}
TRANSCRIPT_EXTENSIONS = {".txt", ".srt"}

MAX_MEDIA_SIZE_BYTES = 100 * 1024 * 1024
MAX_TRANSCRIPT_SIZE_BYTES = 5 * 1024 * 1024

STEP_TEMPLATES = [
    ("validation", "File validation"),
    ("audio_conversion", "Audio conversion"),
    ("transcription", "Transcription"),
    ("chunking", "Text chunking"),
    ("embedding", "Embedding generation"),
    ("indexing", "ChromaDB indexing"),
    ("completed", "Import completed"),
]

_jobs_lock = threading.Lock()
_import_jobs: dict[str, dict] = {}
_whisper_model = None
_whisper_lock = threading.Lock()


def get_whisper_model():
    """Lazily load OpenAI Whisper base model once and reuse across media imports."""
    global _whisper_model
    with _whisper_lock:
        if _whisper_model is None:
            import whisper

            logger.info("Loading Whisper 'base' model for authorized media import...")
            _whisper_model = whisper.load_model("base")
        return _whisper_model


def _ensure_import_dirs(project_root: Path) -> dict[str, Path]:
    """Create isolated import storage directories without touching original RAG folders."""
    base = project_root / "imports"
    dirs = {
        "base": base,
        "media": base / "media",
        "audios": base / "audios",
        "transcripts": base / "transcripts",
        "chunks": base / "chunks",
        "history": base / "history.json",
    }
    for key in ("base", "media", "audios", "transcripts", "chunks"):
        dirs[key].mkdir(parents=True, exist_ok=True)
    return dirs


def _load_history(history_path: Path) -> list[dict]:
    """Read persisted import history records."""
    if not history_path.is_file():
        return []
    try:
        with open(history_path, "r", encoding="utf-8") as handle:
            data = json.load(handle)
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _save_history_entry(history_path: Path, entry: dict) -> None:
    """Append or update an entry in imports/history.json safely."""
    with _jobs_lock:
        entries = _load_history(history_path)
        entries = [item for item in entries if item.get("job_id") != entry.get("job_id")]
        entries.insert(0, entry)
        with open(history_path, "w", encoding="utf-8") as handle:
            json.dump(entries, handle, indent=2, ensure_ascii=False)


def get_import_history(project_root: Path) -> list[dict]:
    """Return persisted import history."""
    dirs = _ensure_import_dirs(project_root)
    return _load_history(dirs["history"])


def get_imported_stats(project_root: Path) -> dict:
    """Return real counts of newly imported transcripts and unique video sources."""
    dirs = _ensure_import_dirs(project_root)
    transcript_count = sum(
        1
        for item in dirs["transcripts"].iterdir()
        if item.is_file() and item.suffix.lower() == ".txt"
    )
    history = _load_history(dirs["history"])
    completed_video_ids = {
        item.get("video_id")
        for item in history
        if item.get("status") == "completed" and item.get("video_id")
    }
    return {
        "newly_imported_transcripts": transcript_count,
        "imported_video_ids_count": len(completed_video_ids),
    }


def _slugify(value: str, fallback: str = "imported_content") -> str:
    """Create a filesystem-safe stem preserving readable characters."""
    cleaned = re.sub(r"[^\w\s-]", "", value or "").strip()
    cleaned = re.sub(r"[-\s]+", "_", cleaned)
    return cleaned[:64] or fallback


def parse_srt_to_text(raw_srt: str) -> str:
    """Extract clean spoken text from an .srt subtitle file."""
    lines = []
    timestamp_re = re.compile(r"^\d{2}:\d{2}:\d{2}[,\.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,\.]\d{3}")
    for line in raw_srt.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.isdigit():
            continue
        if timestamp_re.match(stripped):
            continue
        no_tags = re.sub(r"<[^>]+>", "", stripped).strip()
        if no_tags:
            lines.append(no_tags)
    return " ".join(lines).strip()


def _init_steps() -> list[dict]:
    return [{"key": key, "label": label, "status": "pending"} for key, label in STEP_TEMPLATES]


def _set_step(job_id: str, step_key: str, status: str) -> None:
    with _jobs_lock:
        job = _import_jobs.get(job_id)
        if not job:
            return
        for step in job["steps"]:
            if step["key"] == step_key:
                step["status"] = status
                break


def _update_job(job_id: str, **fields) -> None:
    with _jobs_lock:
        job = _import_jobs.get(job_id)
        if job:
            job.update(fields)


def get_job_status(job_id: str) -> dict | None:
    with _jobs_lock:
        job = _import_jobs.get(job_id)
        if not job:
            return None
        return {
            **job,
            "steps": [dict(s) for s in job["steps"]],
        }


def _find_duplicate_import(project_root: Path, content_hash: str) -> dict | None:
    """Check whether identical content has already been successfully imported."""
    for entry in get_import_history(project_root):
        if entry.get("status") == "completed" and entry.get("content_hash") == content_hash:
            return entry
    return None


def _convert_video_to_mp3(input_path: Path, output_mp3: Path) -> None:
    """Convert an authorized video file to MP3 using FFmpeg."""
    command = [
        "ffmpeg",
        "-y",
        "-i",
        str(input_path),
        "-vn",
        "-acodec",
        "libmp3lame",
        "-q:a",
        "2",
        str(output_mp3),
    ]
    try:
        subprocess.run(
            command,
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
    except FileNotFoundError as error:
        raise RuntimeError("FFmpeg is not installed or accessible on the backend.") from error
    except subprocess.CalledProcessError as error:
        raise RuntimeError(f"FFmpeg audio conversion failed: {(error.stderr or '').strip()[:180]}") from error


def _run_import_job(
    job_id: str,
    project_root: Path,
    mode: str,
    raw_bytes: bytes | None,
    original_filename: str,
    pasted_text: str | None,
    metadata_input: dict,
    content_hash: str,
) -> None:
    """Execute the 7-step import pipeline and update job progress."""
    dirs = _ensure_import_dirs(project_root)
    short_hash = content_hash[:8]
    import_date = datetime.now(timezone.utc).isoformat()
    title_or_name = metadata_input.get("video_title") or Path(original_filename).stem or "imported_transcript"
    safe_stem = f"{_slugify(title_or_name)}_{short_hash}"
    source_txt_filename = f"{safe_stem}.txt"

    try:
        # 1. File validation
        _set_step(job_id, "validation", "running")
        if mode == "transcript_text":
            transcript_text = (pasted_text or "").strip()
            if len(transcript_text) < 10:
                raise ValueError("Transcript text is too short (minimum 10 characters).")
        elif mode == "transcript_file":
            ext = Path(original_filename).suffix.lower()
            decoded = (raw_bytes or b"").decode("utf-8", errors="replace").strip()
            transcript_text = parse_srt_to_text(decoded) if ext == ".srt" else decoded
            if len(transcript_text) < 10:
                raise ValueError("Uploaded transcript file does not contain enough text.")
        elif mode in ("video", "audio"):
            if not raw_bytes:
                raise ValueError("Uploaded media file is empty.")
        else:
            raise ValueError("Unsupported import mode.")
        _set_step(job_id, "validation", "completed")

        # 2. Audio conversion
        if mode == "video":
            _set_step(job_id, "audio_conversion", "running")
            ext = Path(original_filename).suffix.lower()
            saved_media = dirs["media"] / f"{safe_stem}{ext}"
            saved_media.write_bytes(raw_bytes)
            audio_path = dirs["audios"] / f"{safe_stem}.mp3"
            _convert_video_to_mp3(saved_media, audio_path)
            _set_step(job_id, "audio_conversion", "completed")
        elif mode == "audio":
            _set_step(job_id, "audio_conversion", "skipped")
            ext = Path(original_filename).suffix.lower()
            audio_path = dirs["audios"] / f"{safe_stem}{ext}"
            audio_path.write_bytes(raw_bytes)
        else:
            _set_step(job_id, "audio_conversion", "skipped")
            audio_path = None

        # 3. Transcription
        if mode in ("video", "audio"):
            _set_step(job_id, "transcription", "running")
            import torch

            whisper_model = get_whisper_model()
            use_fp16 = torch.cuda.is_available()
            result = whisper_model.transcribe(str(audio_path), fp16=use_fp16)
            transcript_text = (result.get("text") or "").strip()
            if not transcript_text:
                raise ValueError("Whisper transcription produced empty text.")
            _set_step(job_id, "transcription", "completed")
        else:
            _set_step(job_id, "transcription", "skipped")

        # Save validated transcript under imports/transcripts/
        transcript_path = dirs["transcripts"] / source_txt_filename
        transcript_path.write_text(transcript_text + "\n", encoding="utf-8")

        # 4. Text chunking (reusing chunk_text.split_text_into_chunks)
        _set_step(job_id, "chunking", "running")
        text_chunks = split_text_into_chunks(transcript_text, CHUNK_SIZE, CHUNK_OVERLAP)
        if not text_chunks:
            raise ValueError("No valid text chunks could be generated.")

        chunk_records = []
        for idx, chunk_text in enumerate(text_chunks, start=1):
            chunk_id = f"import_{safe_stem}_chunk_{idx:03d}"
            chunk_records.append({
                "chunk_id": chunk_id,
                "source_file": source_txt_filename,
                "source_type": metadata_input["source_type"],
                "video_id": metadata_input.get("video_id") or "",
                "video_title": metadata_input.get("video_title") or "",
                "channel_name": metadata_input.get("channel_name") or "",
                "chunk_index": idx,
                "import_date": import_date,
                "text": chunk_text,
            })

        chunk_json_path = dirs["chunks"] / f"{safe_stem}.json"
        chunk_json_path.write_text(
            json.dumps(chunk_records, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        _set_step(job_id, "chunking", "completed")

        # 5. Embedding generation (reusing retriever.get_embedding_model)
        _set_step(job_id, "embedding", "running")
        embed_model = get_embedding_model()
        texts = [rec["text"] for rec in chunk_records]
        embeddings = embed_model.encode(texts).tolist()
        _set_step(job_id, "embedding", "completed")

        # 6. ChromaDB indexing (reusing retriever.get_chroma_collection)
        _set_step(job_id, "indexing", "running")
        collection = get_chroma_collection()
        ids = [rec["chunk_id"] for rec in chunk_records]

        existing = set((collection.get(ids=ids, include=[]) or {}).get("ids") or [])
        if existing:
            raise ValueError("These chunks are already indexed in ChromaDB.")

        metadatas = [
            {
                "source_file": rec["source_file"],
                "source_type": rec["source_type"],
                "video_id": rec["video_id"],
                "video_title": rec["video_title"],
                "channel_name": rec["channel_name"],
                "chunk_id": rec["chunk_id"],
                "chunk_index": int(rec["chunk_index"]),
                "import_date": rec["import_date"],
            }
            for rec in chunk_records
        ]

        collection.add(
            ids=ids,
            embeddings=embeddings,
            documents=texts,
            metadatas=metadatas,
        )

        # Verify ChromaDB actually persisted every new ID before reporting success
        verified = set((collection.get(ids=ids, include=[]) or {}).get("ids") or [])
        if len(verified) != len(ids):
            raise RuntimeError("ChromaDB failed to confirm all newly indexed chunks.")
        total_collection_records = collection.count()
        _set_step(job_id, "indexing", "completed")

        # 7. Import completed
        _set_step(job_id, "completed", "completed")
        _update_job(
            job_id,
            status="completed",
            source_file=source_txt_filename,
            newly_indexed_chunks=len(ids),
            total_indexed_records=total_collection_records,
            import_date=import_date,
        )

        _save_history_entry(
            dirs["history"],
            {
                "job_id": job_id,
                "status": "completed",
                "source_file": source_txt_filename,
                "source_type": metadata_input["source_type"],
                "video_id": metadata_input.get("video_id") or "",
                "video_title": metadata_input.get("video_title") or source_txt_filename,
                "channel_name": metadata_input.get("channel_name") or "",
                "newly_indexed_chunks": len(ids),
                "import_date": import_date,
                "content_hash": content_hash,
            },
        )
    except Exception as error:
        logger.error("Knowledge import failed (job=%s): %s", job_id, error)
        with _jobs_lock:
            job = _import_jobs.get(job_id)
            if job:
                for step in job["steps"]:
                    if step["status"] == "running":
                        step["status"] = "failed"
                        break
        _update_job(job_id, status="failed", error=str(error))


def start_import_job(
    project_root: Path,
    *,
    filename: str | None,
    file_bytes: bytes | None,
    transcript_text: str | None,
    video_id: str | None,
    video_title: str | None,
    channel_name: str | None,
    source_type: str | None,
) -> dict:
    """Validate incoming upload/transcript, prevent duplicates, and start background job."""
    has_file = bool(filename and file_bytes is not None)
    has_text = bool(transcript_text and transcript_text.strip())

    if not has_file and not has_text:
        raise ValueError("Please upload an authorized media/transcript file or paste transcript text.")

    if has_file:
        ext = Path(filename).suffix.lower()
        if ext in VIDEO_EXTENSIONS:
            mode = "video"
            if len(file_bytes) > MAX_MEDIA_SIZE_BYTES:
                raise ValueError("Video file exceeds the 100 MB upload limit.")
            default_source_type = "youtube_authorized_media" if video_id else "uploaded_media"
        elif ext in AUDIO_EXTENSIONS:
            mode = "audio"
            if len(file_bytes) > MAX_MEDIA_SIZE_BYTES:
                raise ValueError("Audio file exceeds the 100 MB upload limit.")
            default_source_type = "youtube_authorized_media" if video_id else "uploaded_media"
        elif ext in TRANSCRIPT_EXTENSIONS:
            mode = "transcript_file"
            if len(file_bytes) > MAX_TRANSCRIPT_SIZE_BYTES:
                raise ValueError("Transcript file exceeds the 5 MB upload limit.")
            default_source_type = "youtube_authorized_transcript" if video_id else "uploaded_transcript"
        else:
            allowed = ", ".join(sorted(VIDEO_EXTENSIONS | AUDIO_EXTENSIONS | TRANSCRIPT_EXTENSIONS))
            raise ValueError(f"Unsupported file format '{ext}'. Allowed formats: {allowed}")

        hash_payload = file_bytes + f"|{video_id or ''}".encode("utf-8")
        content_hash = hashlib.sha256(hash_payload).hexdigest()
        effective_filename = filename
    else:
        cleaned_text = transcript_text.strip()
        if len(cleaned_text.encode("utf-8")) > MAX_TRANSCRIPT_SIZE_BYTES:
            raise ValueError("Pasted transcript exceeds the 5 MB limit.")
        if len(cleaned_text) < 10:
            raise ValueError("Transcript text is too short (minimum 10 characters).")
        mode = "transcript_text"
        file_bytes = None
        effective_filename = f"{_slugify(video_title or 'pasted_transcript')}.txt"
        default_source_type = "youtube_authorized_transcript" if video_id else "pasted_transcript"
        hash_payload = f"{cleaned_text}|{video_id or ''}".encode("utf-8")
        content_hash = hashlib.sha256(hash_payload).hexdigest()

    duplicate = _find_duplicate_import(project_root, content_hash)
    if duplicate:
        raise FileExistsError(
            f"This content has already been imported as '{duplicate['source_file']}'."
        )

    job_id = str(uuid.uuid4())
    meta_payload = {
        "video_id": (video_id or "").strip(),
        "video_title": (video_title or "").strip(),
        "channel_name": (channel_name or "").strip(),
        "source_type": (source_type or default_source_type).strip(),
    }

    initial_job = {
        "job_id": job_id,
        "status": "processing",
        "mode": mode,
        "source_file": None,
        "newly_indexed_chunks": 0,
        "total_indexed_records": None,
        "error": None,
        "steps": _init_steps(),
    }

    with _jobs_lock:
        _import_jobs[job_id] = initial_job

    worker = threading.Thread(
        target=_run_import_job,
        args=(
            job_id,
            project_root,
            mode,
            file_bytes,
            effective_filename,
            transcript_text,
            meta_payload,
            content_hash,
        ),
        daemon=True,
    )
    worker.start()

    return get_job_status(job_id)
