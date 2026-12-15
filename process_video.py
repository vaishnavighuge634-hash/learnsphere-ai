import os
import re
import subprocess

# Folders for input videos and output MP3 audio files
VIDEOS_FOLDER = "videos"
AUDIOS_FOLDER = "audios"

# Supported video file extensions (checked case-insensitively)
SUPPORTED_EXTENSIONS = (".mp4", ".webm", ".mkv", ".mov")


def build_mp3_filename(video_filename):
    """Create the output MP3 filename from the original video filename."""
    # Separate the filename from its extension (e.g., "clip.mp4" -> "clip")
    base_name, _ = os.path.splitext(video_filename)

    # If the filename contains a tutorial number after '#' (e.g., "Intro #3"),
    # extract that number and place it at the start of the MP3 filename.
    match = re.search(r"#(\d+)", base_name)
    if match:
        tutorial_number = match.group(1)
        clean_name = re.sub(r"\s*#\d+\s*", " ", base_name).strip(" -_")
        if clean_name:
            return f"{tutorial_number}_{clean_name}.mp3"
        return f"{tutorial_number}.mp3"

    # Otherwise, preserve the original filename with an .mp3 extension
    return f"{base_name}.mp3"


def convert_videos_to_mp3():
    """Convert all supported videos in the videos folder to MP3 in the audios folder."""
    # Check that the input videos folder exists
    if not os.path.isdir(VIDEOS_FOLDER):
        print(f"Error: '{VIDEOS_FOLDER}' folder not found.")
        return

    # Create the audios folder automatically if it does not already exist
    os.makedirs(AUDIOS_FOLDER, exist_ok=True)

    # Read and sort all entries in the videos folder
    files = sorted(os.listdir(VIDEOS_FOLDER))

    converted_count = 0
    skipped_count = 0
    failed_count = 0

    for filename in files:
        input_path = os.path.join(VIDEOS_FOLDER, filename)

        # Skip subfolders and non-video files (e.g., existing .mp3 files)
        if not os.path.isfile(input_path):
            continue
        if not filename.lower().endswith(SUPPORTED_EXTENSIONS):
            continue

        mp3_filename = build_mp3_filename(filename)
        output_path = os.path.join(AUDIOS_FOLDER, mp3_filename)

        # Skip videos that have already been converted
        if os.path.exists(output_path):
            print(f"Skipping (already converted): {filename} -> {mp3_filename}")
            skipped_count += 1
            continue

        print(f"Converting: {filename} -> {mp3_filename}")

        # Pass arguments as a list so spaces and special characters work safely
        command = [
            "ffmpeg",
            "-i", input_path,
            "-vn",                    # Exclude video stream (audio only)
            "-acodec", "libmp3lame",  # Convert audio to MP3 format
            "-q:a", "2",              # High VBR audio quality (~190 kbps)
            output_path,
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
            print(f"Success: {mp3_filename}\n")
            converted_count += 1
        except FileNotFoundError:
            print("Error: FFmpeg is not installed or not accessible from the terminal.")
            return
        except subprocess.CalledProcessError as error:
            print(f"Error converting '{filename}':")
            print(error.stderr.strip())
            print()
            # Clean up any incomplete output file created before failure
            if os.path.exists(output_path):
                os.remove(output_path)
            failed_count += 1

    print(
        f"Finished! Converted: {converted_count}, "
        f"Skipped: {skipped_count}, Failed: {failed_count}"
    )


if __name__ == "__main__":
    convert_videos_to_mp3()
