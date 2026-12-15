import json
import os
import chromadb
from sentence_transformers import SentenceTransformer

# Folders and configuration
CHUNKS_FOLDER = "chunks"
VECTOR_DB_FOLDER = "vector_db"
COLLECTION_NAME = "rag_chunks"
EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"


def load_chunks_from_folder(chunks_folder):
    """Read all valid chunk records from JSON files inside the chunks folder."""
    all_records = []
    json_files = [
        f for f in sorted(os.listdir(chunks_folder))
        if os.path.isfile(os.path.join(chunks_folder, f)) and f.lower().endswith(".json")
    ]

    for filename in json_files:
        file_path = os.path.join(chunks_folder, filename)
        try:
            with open(file_path, "r", encoding="utf-8") as json_file:
                data = json.load(json_file)
        except (json.JSONDecodeError, OSError) as error:
            print(f"Warning: Could not read '{filename}': {error}")
            continue

        if not isinstance(data, list):
            print(f"Warning: Skipping '{filename}' (expected a JSON list).")
            continue

        all_records.extend(data)

    return json_files, all_records


def create_embeddings_and_index():
    """Generate embeddings for all chunks and store them in a persistent ChromaDB."""
    # Check that the chunks folder exists
    if not os.path.isdir(CHUNKS_FOLDER):
        print(f"Error: '{CHUNKS_FOLDER}' folder not found.")
        return

    json_files, records = load_chunks_from_folder(CHUNKS_FOLDER)
    if not json_files:
        print(f"No JSON chunk files found in '{CHUNKS_FOLDER}'.")
        return

    print(f"Found {len(json_files)} JSON file(s) with {len(records)} chunk record(s).")

    # Connect to persistent ChromaDB stored in vector_db/
    os.makedirs(VECTOR_DB_FOLDER, exist_ok=True)
    client = chromadb.PersistentClient(path=VECTOR_DB_FOLDER)
    collection = client.get_or_create_collection(name=COLLECTION_NAME)

    # Fetch existing IDs so already-indexed chunks are skipped without duplicates
    existing_ids = set(collection.get(include=[])["ids"])

    # Load the SentenceTransformer model only once (prefer local cache if available)
    print(f"Loading embedding model '{EMBEDDING_MODEL_NAME}'...")
    try:
        model = SentenceTransformer(EMBEDDING_MODEL_NAME, local_files_only=True)
    except OSError:
        model = SentenceTransformer(EMBEDDING_MODEL_NAME)
    print("Embedding model loaded successfully.\n")

    indexed_count = 0
    skipped_existing = 0
    skipped_invalid = 0
    total_records = len(records)

    for index, record in enumerate(records, start=1):
        chunk_id = str(record.get("chunk_id", "")).strip()
        text = str(record.get("text", "")).strip()
        source_file = str(record.get("source_file", "")).strip()
        chunk_index = record.get("chunk_index", 0)

        # Handle missing ID or empty text safely
        if not chunk_id or not text:
            print(f"[{index}/{total_records}] Skipping invalid/empty chunk record.")
            skipped_invalid += 1
            continue

        # Skip chunks that already exist in ChromaDB
        if chunk_id in existing_ids:
            print(f"[{index}/{total_records}] Skipping (already indexed): {chunk_id}")
            skipped_existing += 1
            continue

        print(f"[{index}/{total_records}] Embedding & indexing: {chunk_id} (source: {source_file})")

        # Convert chunk text into a numerical embedding vector
        embedding_vector = model.encode(text).tolist()

        # Store vector, document text, and metadata using upsert to prevent duplicates
        collection.upsert(
            ids=[chunk_id],
            embeddings=[embedding_vector],
            documents=[text],
            metadatas=[{
                "chunk_id": chunk_id,
                "source_file": source_file,
                "chunk_index": int(chunk_index),
            }],
        )
        indexed_count += 1

    print(
        f"\nFinished! Newly indexed: {indexed_count}, "
        f"Skipped (existing): {skipped_existing}, "
        f"Skipped (empty/invalid): {skipped_invalid}, "
        f"Total in ChromaDB '{COLLECTION_NAME}': {collection.count()}"
    )


if __name__ == "__main__":
    create_embeddings_and_index()
