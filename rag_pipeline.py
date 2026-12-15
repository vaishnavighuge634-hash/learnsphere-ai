import argparse
import logging
import os
import re
from dotenv import load_dotenv
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from retriever import (
    DEFAULT_TOP_K,
    get_chroma_collection,
    get_embedding_model,
    retrieve_relevant_chunks,
)

# Load environment variables from a local .env file if present
load_dotenv()

# Configurable Gemini model name and request timeout (in milliseconds)
DEFAULT_LLM_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
REQUEST_TIMEOUT_MS = 90000


logger = logging.getLogger("learnsphere.rag")


def sanitize_error_text(text):
    """Remove any API key from error messages before displaying or logging them."""
    message = str(text or "").strip()
    for env_var in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
        secret = (os.getenv(env_var) or "").strip()
        if secret:
            message = message.replace(secret, "***REDACTED***")
    return message


def contains_html(text):
    """Return True if the text appears to contain an HTML document or markup."""
    lowered = str(text or "").lower()
    return (
        "<html" in lowered
        or "<!doctype" in lowered
        or "<body" in lowered
        or "<head" in lowered
        or bool(re.search(r"<(div|title|h1|p|style)\b", lowered))
    )


def summarize_safe_log_message(text, max_length=240):
    """Sanitize secrets and collapse raw HTML error bodies for safe backend logs."""
    cleaned = sanitize_error_text(text)
    if contains_html(cleaned):
        title_match = re.search(r"<title>(.*?)</title>", cleaned, flags=re.IGNORECASE | re.DOTALL)
        title = re.sub(r"\s+", " ", title_match.group(1)).strip() if title_match else ""
        if title:
            return f"Upstream HTML error page ({title})"
        return "Upstream HTML error page returned by gateway"
    single_line = re.sub(r"\s+", " ", cleaned).strip()
    if len(single_line) > max_length:
        return single_line[:max_length] + "..."
    return single_line


def get_gemini_api_key():
    """Read the Gemini API key from environment variables without exposing it."""
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise ValueError(
            "Gemini API key is missing. Add GEMINI_API_KEY to a .env file "
            "or set it as an environment variable before running the pipeline."
        )
    return api_key


def create_gemini_client():
    """Create and return a configured Google Gemini API client."""
    api_key = get_gemini_api_key()
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=REQUEST_TIMEOUT_MS),
    )


def build_rag_prompt(question, retrieved_chunks):
    """Build a grounded prompt combining retrieved transcript chunks and the question."""
    context_blocks = []
    for index, chunk in enumerate(retrieved_chunks, start=1):
        context_blocks.append(
            f"[Chunk {index} | Source: {chunk['source_file']} | "
            f"Chunk ID: {chunk['chunk_id']} | Distance: {chunk['distance']:.4f}]\n"
            f"{chunk['text']}"
        )

    formatted_context = "\n\n".join(context_blocks)

    prompt = f"""You are a helpful teaching assistant answering questions strictly from video transcript excerpts.

Follow these rules carefully:
1. Answer ONLY using the Retrieved Context below.
2. Do NOT invent facts or assume information exists in the videos if it is not shown in the Retrieved Context.
3. If the Retrieved Context does not contain enough information to answer the question, clearly state: "The available video transcripts do not provide enough information to answer this question."
4. Explain concepts in simple, beginner-friendly English and keep the answer concise.
5. Clearly distinguish what is supported by the Retrieved Context from anything not available in it.
6. Mention the source transcript filename(s) used to support your answer.

Retrieved Context:
{formatted_context}

User Question:
{question}

Grounded Answer:"""
    return prompt


def generate_grounded_answer(question, top_k=DEFAULT_TOP_K, model_name=DEFAULT_LLM_MODEL, client=None):
    """Retrieve relevant chunks and generate a grounded answer via Gemini."""
    if not isinstance(question, str) or not question.strip():
        raise ValueError("Question cannot be empty. Please enter a valid question.")

    cleaned_question = question.strip()

    # Step 1: Retrieve relevant transcript chunks from ChromaDB
    retrieved_chunks = retrieve_relevant_chunks(cleaned_question, top_k=top_k)
    if not retrieved_chunks:
        return {
            "answer": "No relevant chunks were found in the vector database.",
            "sources": [],
            "chunks": [],
        }

    # Preserve unique source filenames in order of relevance
    sources = []
    for chunk in retrieved_chunks:
        source_file = chunk.get("source_file", "Unknown")
        if source_file not in sources:
            sources.append(source_file)

    # Step 2: Prepare prompt and call the Gemini LLM
    prompt = build_rag_prompt(cleaned_question, retrieved_chunks)
    llm_client = client if client is not None else create_gemini_client()

    try:
        response = llm_client.models.generate_content(
            model=model_name,
            contents=prompt,
        )
    except genai_errors.APIError as error:
        exc_name = type(error).__name__
        status_code = getattr(error, "code", None)
        status_text = getattr(error, "status", None)
        raw_message = getattr(error, "message", None) or str(error)
        safe_log_msg = summarize_safe_log_message(raw_message)
        logger.error(
            "Gemini API error (%s, code=%s, status=%s): %s",
            exc_name,
            status_code,
            status_text,
            safe_log_msg,
        )

        if status_code in (401, 403) or "API_KEY_INVALID" in safe_log_msg:
            raise RuntimeError(
                "AI service authentication failed. Please check the backend API configuration."
            ) from error
        if status_code == 404 or status_text == "NOT_FOUND":
            raise RuntimeError(
                f"Configured AI model '{model_name}' is unavailable. Please check the backend model setting."
            ) from error
        if status_code == 429 or "RESOURCE_EXHAUSTED" in safe_log_msg:
            raise RuntimeError(
                "The AI service is temporarily busy due to rate limits. Please wait a moment and try again."
            ) from error
        if (isinstance(status_code, int) and status_code >= 500) or exc_name == "ServerError" or contains_html(raw_message):
            raise RuntimeError(
                "The AI service is temporarily unavailable. Please try again in a moment."
            ) from error
        raise RuntimeError(
            "The AI service could not process your request right now. Please try again."
        ) from error
    except TimeoutError as error:
        logger.error("Gemini request timed out (%s)", type(error).__name__)
        raise RuntimeError(
            "The AI service request timed out. Please try again."
        ) from error
    except OSError as error:
        logger.error("Network error calling Gemini (%s): %s", type(error).__name__, summarize_safe_log_message(error))
        raise RuntimeError(
            "Unable to reach the AI service right now. Please check your network connection and try again."
        ) from error
    except Exception as error:
        exc_name = type(error).__name__
        logger.error("Unexpected error calling Gemini (%s): %s", exc_name, summarize_safe_log_message(error))
        if "Timeout" in exc_name:
            raise RuntimeError(
                "The AI service request timed out. Please try again."
            ) from error
        if "Connect" in exc_name:
            raise RuntimeError(
                "Unable to reach the AI service right now. Please check your network connection and try again."
            ) from error
        raise RuntimeError(
            "The AI service is temporarily unavailable. Please try again in a moment."
        ) from error

    answer_text = getattr(response, "text", None)
    if not answer_text or not answer_text.strip():
        raise RuntimeError("Received an empty or unexpected response from the Gemini model.")

    return {
        "answer": answer_text.strip(),
        "sources": sources,
        "chunks": retrieved_chunks,
    }


def display_rag_response(question, result):
    """Display the generated answer and source filenames cleanly."""
    print(f"\nQuestion: {question}")
    print("=" * 60)
    print("Answer:")
    print(result["answer"])
    print("\nSources Used:")
    if result["sources"]:
        for source in result["sources"]:
            print(f"  - {source}")
    else:
        print("  - None")
    print("=" * 60)


def run_interactive_pipeline(top_k=DEFAULT_TOP_K, model_name=DEFAULT_LLM_MODEL):
    """Run an interactive Q&A loop in the terminal."""
    try:
        collection = get_chroma_collection()
        print(f"Connected to ChromaDB ({collection.count()} records available).")
        get_embedding_model()
        client = create_gemini_client()
        print(f"Gemini LLM configured (model: {model_name}).")
    except Exception as error:
        print(f"Startup Error: {error}")
        return

    print("\nAsk a question about your course videos (or type 'exit' to quit).")

    while True:
        try:
            user_question = input("\nEnter your question: ")
        except EOFError:
            break

        cleaned = user_question.strip()
        if cleaned.lower() in ("exit", "quit"):
            print("Exiting RAG pipeline.")
            break

        if not cleaned:
            print("Error: Question cannot be empty. Please enter a question.")
            continue

        try:
            result = generate_grounded_answer(
                cleaned,
                top_k=top_k,
                model_name=model_name,
                client=client,
            )
            display_rag_response(cleaned, result)
        except Exception as error:
            print(f"Error: {error}")


def main():
    parser = argparse.ArgumentParser(
        description="End-to-end RAG Q&A pipeline using ChromaDB and Google Gemini."
    )
    parser.add_argument(
        "--query",
        type=str,
        default=None,
        help="Optional single question to answer without entering interactive mode.",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=DEFAULT_TOP_K,
        help=f"Number of chunks to retrieve (default: {DEFAULT_TOP_K}).",
    )
    parser.add_argument(
        "--model",
        type=str,
        default=DEFAULT_LLM_MODEL,
        help=f"Gemini model name (default: {DEFAULT_LLM_MODEL}).",
    )
    args = parser.parse_args()

    if args.query is not None:
        try:
            result = generate_grounded_answer(
                args.query,
                top_k=args.top_k,
                model_name=args.model,
            )
            display_rag_response(args.query.strip(), result)
        except Exception as error:
            print(f"Error: {error}")
    else:
        run_interactive_pipeline(top_k=args.top_k, model_name=args.model)


if __name__ == "__main__":
    main()
