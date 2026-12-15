import os
import torch
import whisper

# Folders for input MP3 files and output text transcripts
AUDIOS_FOLDER = "audios"
TRANSCRIPTS_FOLDER = "transcripts"

# Whisper model size ("tiny", "base", "small", "medium", "large")
MODEL_NAME = "base"


def is_valid_transcript(transcript_path):
    """Return True if the transcript file already exists and contains non-empty text."""
    if not os.path.isfile(transcript_path):
        return False
    with open(transcript_path, "r", encoding="utf-8", errors="replace") as text_file:
        return bool(text_file.read().strip())


def transcribe_audios():
    """Transcribe all MP3 files in the audios folder into text files."""
    # Check that the audios folder exists
    if not os.path.isdir(AUDIOS_FOLDER):
        print(f"Error: '{AUDIOS_FOLDER}' folder not found.")
        return

    # Create the transcripts folder automatically if it does not exist
    os.makedirs(TRANSCRIPTS_FOLDER, exist_ok=True)

    # Collect and sort all .mp3 files in the audios folder
    mp3_files = [
        f for f in sorted(os.listdir(AUDIOS_FOLDER))
        if os.path.isfile(os.path.join(AUDIOS_FOLDER, f)) and f.lower().endswith(".mp3")
    ]

    if not mp3_files:
        print(f"No MP3 files found in '{AUDIOS_FOLDER}'.")
        return

    total_files = len(mp3_files)
    print(f"Found {total_files} MP3 file(s) in '{AUDIOS_FOLDER}'.")

    # Load the Whisper model once before processing all files
    print(f"Loading Whisper '{MODEL_NAME}' model...")
    model = whisper.load_model(MODEL_NAME)
    use_fp16 = torch.cuda.is_available()
    print("Model loaded successfully.\n")

    success_count = 0
    skipped_count = 0
    failed_count = 0

    for index, audio_filename in enumerate(mp3_files, start=1):
        audio_path = os.path.join(AUDIOS_FOLDER, audio_filename)

        # Preserve the original audio filename with a .txt extension
        base_name, _ = os.path.splitext(audio_filename)
        transcript_filename = f"{base_name}.txt"
        transcript_path = os.path.join(TRANSCRIPTS_FOLDER, transcript_filename)

        # Skip files that have already been successfully transcribed (non-empty)
        if is_valid_transcript(transcript_path):
            print(f"[{index}/{total_files}] Skipping (already transcribed): {audio_filename} -> {transcript_filename}")
            skipped_count += 1
            continue

        print(f"[{index}/{total_files}] Transcribing: {audio_filename} -> {transcript_filename}")

        try:
            # Transcribe audio; disable fp16 on CPU to avoid warnings
            result = model.transcribe(audio_path, fp16=use_fp16)
            transcript_text = result["text"].strip()

            if not transcript_text:
                raise ValueError("Whisper returned empty transcription text.")

            # Save the extracted text to a UTF-8 .txt file
            with open(transcript_path, "w", encoding="utf-8") as text_file:
                text_file.write(transcript_text + "\n")

            print(f"Success: Saved {transcript_filename}\n")
            success_count += 1
        except Exception as error:
            print(f"Error transcribing '{audio_filename}': {error}\n")
            failed_count += 1

    print(
        f"Finished! Successful: {success_count}, "
        f"Skipped: {skipped_count}, Failed: {failed_count}"
    )


if __name__ == "__main__":
    transcribe_audios()
