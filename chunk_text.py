import json
import os

# Folders for input text transcripts and output JSON chunks
TRANSCRIPTS_FOLDER = "transcripts"
CHUNKS_FOLDER = "chunks"

# Configurable word-based chunking settings
CHUNK_SIZE = 500
CHUNK_OVERLAP = 50


def split_text_into_chunks(text, chunk_size=CHUNK_SIZE, overlap=CHUNK_OVERLAP):
    """Split text into word chunks of chunk_size words with overlap words shared."""
    if chunk_size <= 0:
        raise ValueError("CHUNK_SIZE must be greater than 0.")
    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("CHUNK_OVERLAP must be >= 0 and smaller than CHUNK_SIZE.")

    words = text.split()
    if not words:
        return []

    chunks = []
    step = chunk_size - overlap
    total_words = len(words)

    for start in range(0, total_words, step):
        end = start + chunk_size
        chunk_words = words[start:end]
        chunks.append(" ".join(chunk_words))

        # Stop once we reach the end of the text to avoid redundant tail chunks
        if end >= total_words:
            break

    return chunks


def is_valid_chunk_file(chunk_file_path):
    """Return True if a chunk JSON file already exists and contains a non-empty list."""
    if not os.path.isfile(chunk_file_path):
        return False
    try:
        with open(chunk_file_path, "r", encoding="utf-8") as json_file:
            data = json.load(json_file)
        return isinstance(data, list) and len(data) > 0
    except (json.JSONDecodeError, OSError):
        return False


def create_chunks():
    """Read all transcript .txt files and save meaningful JSON chunks."""
    # Check that the transcripts folder exists
    if not os.path.isdir(TRANSCRIPTS_FOLDER):
        print(f"Error: '{TRANSCRIPTS_FOLDER}' folder not found.")
        return

    # Create the chunks folder automatically if it does not exist
    os.makedirs(CHUNKS_FOLDER, exist_ok=True)

    # Collect and sort all .txt files in the transcripts folder
    transcript_files = [
        f for f in sorted(os.listdir(TRANSCRIPTS_FOLDER))
        if os.path.isfile(os.path.join(TRANSCRIPTS_FOLDER, f)) and f.lower().endswith(".txt")
    ]

    if not transcript_files:
        print(f"No transcript files found in '{TRANSCRIPTS_FOLDER}'.")
        return

    total_files = len(transcript_files)
    processed_files = 0
    skipped_files = 0
    empty_files = 0
    total_chunks_generated = 0

    print(
        f"Found {total_files} transcript file(s). "
        f"Chunk size: {CHUNK_SIZE} words, Overlap: {CHUNK_OVERLAP} words.\n"
    )

    for index, filename in enumerate(transcript_files, start=1):
        transcript_path = os.path.join(TRANSCRIPTS_FOLDER, filename)
        base_name, _ = os.path.splitext(filename)
        chunk_filename = f"{base_name}.json"
        chunk_path = os.path.join(CHUNKS_FOLDER, chunk_filename)

        # Do not overwrite an existing valid chunk file
        if is_valid_chunk_file(chunk_path):
            print(f"[{index}/{total_files}] Skipping (already chunked): {filename} -> {chunk_filename}")
            skipped_files += 1
            continue

        with open(transcript_path, "r", encoding="utf-8") as text_file:
            content = text_file.read().strip()

        # Skip empty transcript files safely
        if not content:
            print(f"[{index}/{total_files}] Skipping (empty file): {filename}")
            empty_files += 1
            continue

        text_chunks = split_text_into_chunks(content, CHUNK_SIZE, CHUNK_OVERLAP)
        chunk_records = []

        for chunk_idx, chunk_text in enumerate(text_chunks, start=1):
            chunk_records.append({
                "chunk_id": f"{base_name}_chunk_{chunk_idx:03d}",
                "source_file": filename,
                "chunk_index": chunk_idx,
                "text": chunk_text,
            })

        with open(chunk_path, "w", encoding="utf-8") as json_file:
            json.dump(chunk_records, json_file, indent=2, ensure_ascii=False)

        print(
            f"[{index}/{total_files}] Chunked: {filename} -> {chunk_filename} "
            f"({len(chunk_records)} chunk(s))"
        )
        processed_files += 1
        total_chunks_generated += len(chunk_records)

    print(
        f"\nFinished! Transcript files: {total_files}, "
        f"Processed: {processed_files}, Skipped: {skipped_files}, "
        f"Empty: {empty_files}, Total chunks generated: {total_chunks_generated}"
    )


if __name__ == "__main__":
    create_chunks()
