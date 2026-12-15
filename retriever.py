import argparse
import os
import chromadb
from sentence_transformers import SentenceTransformer

# Must match the settings used in create_embeddings.py
VECTOR_DB_FOLDER = "vector_db"
COLLECTION_NAME = "rag_chunks"
EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"
DEFAULT_TOP_K = 3

# Cached instances so the model and DB connection are loaded only once
_embedding_model = None
_chroma_collection = None


def get_embedding_model():
    """Load the SentenceTransformer embedding model once and reuse it."""
    global _embedding_model
    if _embedding_model is None:
        print(f"Loading embedding model '{EMBEDDING_MODEL_NAME}'...")
        try:
            _embedding_model = SentenceTransformer(
                EMBEDDING_MODEL_NAME, local_files_only=True
            )
        except OSError:
            _embedding_model = SentenceTransformer(EMBEDDING_MODEL_NAME)
        print("Embedding model loaded successfully.")
    return _embedding_model


def get_chroma_collection():
    """Connect to the existing persistent ChromaDB collection once."""
    global _chroma_collection
    if _chroma_collection is None:
        if not os.path.isdir(VECTOR_DB_FOLDER):
            raise FileNotFoundError(
                f"Vector database directory '{VECTOR_DB_FOLDER}' does not exist."
            )

        client = chromadb.PersistentClient(path=VECTOR_DB_FOLDER)
        try:
            _chroma_collection = client.get_collection(name=COLLECTION_NAME)
        except Exception as error:
            raise RuntimeError(
                f"Collection '{COLLECTION_NAME}' was not found in '{VECTOR_DB_FOLDER}': {error}"
            ) from error
    return _chroma_collection


def validate_top_k(top_k):
    """Ensure top_k is a positive integer (reject booleans, zero, negatives, non-ints)."""
    if isinstance(top_k, bool) or not isinstance(top_k, int) or top_k <= 0:
        raise ValueError("top_k must be a positive integer (1 or greater).")
    return top_k


def retrieve_relevant_chunks(query, top_k=DEFAULT_TOP_K):
    """Convert a text query into an embedding and retrieve the top_k matching chunks."""
    if not isinstance(query, str) or not query.strip():
        raise ValueError("Question cannot be empty. Please enter a valid query.")

    top_k = validate_top_k(top_k)
    collection = get_chroma_collection()

    total_records = collection.count()
    if total_records == 0:
        print("Notice: The ChromaDB collection is empty. No chunks available to search.")
        return []

    model = get_embedding_model()
    query_embedding = model.encode(query.strip()).tolist()

    # Clamp n_results to total_records when fewer records exist than top_k
    n_results = min(top_k, total_records)

    raw_results = collection.query(
        query_embeddings=[query_embedding],
        n_results=n_results,
        include=["documents", "metadatas", "distances"],
    )

    ids = raw_results.get("ids", [[]])[0]
    documents = raw_results.get("documents", [[]])[0]
    metadatas = raw_results.get("metadatas", [[]])[0]
    distances = raw_results.get("distances", [[]])[0]

    retrieved_chunks = []
    for chunk_id, doc_text, metadata, distance in zip(ids, documents, metadatas, distances):
        meta = metadata or {}
        retrieved_chunks.append({
            "chunk_id": meta.get("chunk_id", chunk_id),
            "text": doc_text,
            "source_file": meta.get("source_file", "Unknown"),
            "chunk_index": meta.get("chunk_index", 0),
            "distance": float(distance),
        })

    return retrieved_chunks


def display_results(query, results):
    """Print retrieved chunks clearly to the terminal."""
    print(f"\nSearch Results for: \"{query}\"")
    print("=" * 60)

    if not results:
        print("No matching chunks found.\n")
        return

    for rank, item in enumerate(results, start=1):
        print(f"Result #{rank}")
        print(f"  Chunk ID      : {item['chunk_id']}")
        print(f"  Source File   : {item['source_file']}")
        print(f"  Chunk Index   : {item['chunk_index']}")
        print(f"  Distance Score: {item['distance']:.4f}")
        print(f"  Text          : {item['text']}")
        print("-" * 60)


def parse_top_k_input(raw_value):
    """Parse terminal top_k input, defaulting to DEFAULT_TOP_K when blank."""
    cleaned = raw_value.strip()
    if not cleaned:
        return DEFAULT_TOP_K
    try:
        parsed = int(cleaned)
    except ValueError as error:
        raise ValueError(f"Invalid top_k value '{cleaned}'. Please enter a positive integer.") from error
    return validate_top_k(parsed)


def run_interactive_cli():
    """Run an interactive terminal loop for repeated semantic search queries."""
    try:
        collection = get_chroma_collection()
        print(f"Connected to ChromaDB '{COLLECTION_NAME}' ({collection.count()} records available).")
        get_embedding_model()
    except Exception as error:
        print(f"Startup Error: {error}")
        return

    print("\nType your question below (or type 'exit' to quit).")

    while True:
        try:
            user_query = input("\nEnter your question: ")
        except EOFError:
            break

        if user_query.strip().lower() in ("exit", "quit"):
            print("Exiting retriever.")
            break

        if not user_query.strip():
            print("Error: Question cannot be empty. Please enter a question.")
            continue

        try:
            raw_top_k = input(f"Number of results to retrieve (default {DEFAULT_TOP_K}): ")
        except EOFError:
            raw_top_k = ""

        try:
            top_k = parse_top_k_input(raw_top_k)
            results = retrieve_relevant_chunks(user_query, top_k=top_k)
            display_results(user_query.strip(), results)
        except Exception as error:
            print(f"Error: {error}")


def main():
    parser = argparse.ArgumentParser(
        description="Semantic search retriever using ChromaDB and Sentence Transformers."
    )
    parser.add_argument(
        "--query",
        type=str,
        default=None,
        help="Optional single question to search without entering interactive mode.",
    )
    parser.add_argument(
        "--top-k",
        type=str,
        default=str(DEFAULT_TOP_K),
        help=f"Number of top matching chunks to retrieve (default: {DEFAULT_TOP_K}).",
    )
    args = parser.parse_args()

    if args.query is not None:
        try:
            top_k = parse_top_k_input(args.top_k)
            results = retrieve_relevant_chunks(args.query, top_k=top_k)
            display_results(args.query.strip(), results)
        except Exception as error:
            print(f"Error: {error}")
    else:
        run_interactive_cli()


if __name__ == "__main__":
    main()
