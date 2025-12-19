"""
AssemblyAI Transcription Service
Handles audio upload, transcription with word-level timestamps
"""
import os
import httpx
from typing import Optional
from dotenv import load_dotenv

load_dotenv()

ASSEMBLYAI_API_KEY = os.getenv("ASSEMBLYAI_API_KEY", "")
ASSEMBLYAI_BASE_URL = "https://api.assemblyai.com/v2"


async def upload_audio(file_path: str) -> Optional[str]:
    """
    Upload an audio file to AssemblyAI and return the upload URL.
    """
    if not ASSEMBLYAI_API_KEY:
        raise ValueError("ASSEMBLYAI_API_KEY is not set in .env file")
    
    headers = {"authorization": ASSEMBLYAI_API_KEY}
    
    async with httpx.AsyncClient(timeout=300.0) as client:
        with open(file_path, "rb") as f:
            response = await client.post(
                f"{ASSEMBLYAI_BASE_URL}/upload",
                headers=headers,
                content=f.read()
            )
        
        if response.status_code == 200:
            return response.json().get("upload_url")
        else:
            print(f"Upload failed: {response.text}")
            return None


async def request_transcription(audio_url: str, language_code: str = "en") -> Optional[str]:
    """
    Request transcription for an uploaded audio file.
    Returns the transcript ID for polling.
    """
    if not ASSEMBLYAI_API_KEY:
        raise ValueError("ASSEMBLYAI_API_KEY is not set in .env file")
    
    headers = {
        "authorization": ASSEMBLYAI_API_KEY,
        "content-type": "application/json"
    }
    
    # Map common language codes to AssemblyAI format
    lang_map = {
        "en": "en",
        "de": "de",
        "es": "es",
        "fr": "fr",
        "it": "it",
        "pt": "pt",
        "nl": "nl",
        "ja": "ja",
        "ko": "ko",
        "zh": "zh",
    }
    
    payload = {
        "audio_url": audio_url,
        "language_code": lang_map.get(language_code, language_code),
        "word_boost": [],
        "punctuate": True,
        "format_text": True,
    }
    
    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(
            f"{ASSEMBLYAI_BASE_URL}/transcript",
            headers=headers,
            json=payload
        )
        
        if response.status_code == 200:
            return response.json().get("id")
        else:
            print(f"Transcription request failed: {response.text}")
            return None


async def poll_transcription(transcript_id: str) -> Optional[dict]:
    """
    Poll for transcription completion. Returns the full transcript data when ready.
    """
    if not ASSEMBLYAI_API_KEY:
        raise ValueError("ASSEMBLYAI_API_KEY is not set in .env file")
    
    headers = {"authorization": ASSEMBLYAI_API_KEY}
    
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(
            f"{ASSEMBLYAI_BASE_URL}/transcript/{transcript_id}",
            headers=headers
        )
        
        if response.status_code == 200:
            return response.json()
        else:
            print(f"Polling failed: {response.text}")
            return None


async def transcribe_audio(file_path: str, language_code: str = "en") -> Optional[dict]:
    """
    Full transcription workflow: upload, request, and poll until complete.
    Returns the transcript with word-level timestamps.
    """
    import asyncio
    
    # Step 1: Upload the audio file
    print(f"Uploading audio file: {file_path}")
    upload_url = await upload_audio(file_path)
    if not upload_url:
        return None
    
    # Step 2: Request transcription
    print("Requesting transcription...")
    transcript_id = await request_transcription(upload_url, language_code)
    if not transcript_id:
        return None
    
    # Step 3: Poll until complete
    print(f"Polling for transcript ID: {transcript_id}")
    while True:
        result = await poll_transcription(transcript_id)
        if not result:
            return None
        
        status = result.get("status")
        if status == "completed":
            print("Transcription completed!")
            return result
        elif status == "error":
            print(f"Transcription error: {result.get('error')}")
            return None
        else:
            print(f"Status: {status}, waiting...")
            await asyncio.sleep(3)


def parse_transcript_to_subtitles(transcript_data: dict) -> list:
    """
    Parse AssemblyAI transcript into our subtitle format with sentences and words.
    """
    if not transcript_data:
        return []
    
    words = transcript_data.get("words", [])
    if not words:
        return []
    
    subtitles = []
    current_sentence = {
        "id": 1,
        "start_time": 0,
        "end_time": 0,
        "text": "",
        "translation": "",
        "words": []
    }
    
    sentence_endings = {'.', '!', '?'}
    
    for word_data in words:
        word = {
            "text": word_data.get("text", ""),
            "start": word_data.get("start", 0) / 1000,  # Convert ms to seconds
            "end": word_data.get("end", 0) / 1000
        }
        
        if not current_sentence["words"]:
            current_sentence["start_time"] = word["start"]
        
        current_sentence["words"].append(word)
        current_sentence["end_time"] = word["end"]
        
        # Check if this word ends a sentence
        if any(word["text"].endswith(ending) for ending in sentence_endings):
            current_sentence["text"] = " ".join(w["text"] for w in current_sentence["words"])
            subtitles.append(current_sentence)
            
            current_sentence = {
                "id": len(subtitles) + 1,
                "start_time": 0,
                "end_time": 0,
                "text": "",
                "translation": "",
                "words": []
            }
    
    # Add any remaining words as a final sentence
    if current_sentence["words"]:
        current_sentence["text"] = " ".join(w["text"] for w in current_sentence["words"])
        subtitles.append(current_sentence)
    
    return subtitles
