"""
Language Learning App - FastAPI Backend
Main application entry point with all API endpoints
"""
import os
import json
import uuid
import re
import asyncio
import subprocess
from pathlib import Path
from datetime import datetime
from typing import Optional, List

from fastapi import FastAPI, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse, JSONResponse
from pydantic import BaseModel
from dotenv import load_dotenv

from services import ai_service, translation_service

load_dotenv()

# Initialize FastAPI app
app = FastAPI(
    title="Language Learning App",
    description="Local video & text learning app API",
    version="1.0.0"
)

# Configure CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Paths
BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
SUBTITLE_DIR = DATA_DIR / "subtitle_files"
TEMP_DIR = BASE_DIR / "temp"
PROJECTS_FILE = DATA_DIR / "projects.json"

# Ensure directories exist
DATA_DIR.mkdir(exist_ok=True)
SUBTITLE_DIR.mkdir(exist_ok=True)
TEMP_DIR.mkdir(exist_ok=True)

# Initialize projects file if needed
if not PROJECTS_FILE.exists():
    PROJECTS_FILE.write_text("[]")

# Track active conversions (project_id -> {"process": subprocess.Popen, "progress": 0, "cancelled": False})
active_conversions = {}


# ====================
# Pydantic Models
# ====================

class ProjectCreate(BaseModel):
    title: str
    source_path: str
    source_lang: str  # Language spoken in the video
    target_languages: List[str]  # Languages to translate subtitles into
    type: str = "video"  # "video" or "text"


class TextImport(BaseModel):
    title: str
    content: str
    source_lang: str
    target_languages: List[str]


class WordTranslateRequest(BaseModel):
    word: str
    source_lang: str
    target_lang: str


class AddTranslationRequest(BaseModel):
    target_lang: str


class Project(BaseModel):
    id: str
    title: str
    type: str
    source_path: str
    source_lang: str
    subtitles: dict  # {"en": "video_xxx_en.json", "es": "video_xxx_es.json"}
    status: str
    created_at: str


# ====================
# Helper Functions
# ====================

def load_projects() -> List[dict]:
    """Load all projects from JSON file."""
    try:
        with open(PROJECTS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, FileNotFoundError):
        return []


def save_projects(projects: List[dict]):
    """Save projects to JSON file."""
    with open(PROJECTS_FILE, "w", encoding="utf-8") as f:
        json.dump(projects, f, indent=2, ensure_ascii=False)


def get_project_by_id(project_id: str) -> Optional[dict]:
    """Get a specific project by ID."""
    projects = load_projects()
    for project in projects:
        if project["id"] == project_id:
            return project
    return None


def update_project(project_id: str, updates: dict):
    """Update a project with new data."""
    projects = load_projects()
    for i, project in enumerate(projects):
        if project["id"] == project_id:
            projects[i].update(updates)
            save_projects(projects)
            return projects[i]
    return None


def extract_audio(video_path: str, output_path: str) -> bool:
    """Extract audio from video using ffmpeg."""
    try:
        cmd = [
            "ffmpeg",
            "-i", video_path,
            "-vn",  # No video
            "-acodec", "libmp3lame",
            "-ar", "16000",  # Sample rate for speech recognition
            "-ac", "1",  # Mono
            "-y",  # Overwrite output
            output_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True)
        return result.returncode == 0
    except Exception as e:
        print(f"Audio extraction error: {e}")
        return False


def load_subtitles(subtitle_file: str) -> List[dict]:
    """Load subtitles from JSON file."""
    subtitle_path = SUBTITLE_DIR / subtitle_file
    if subtitle_path.exists():
        with open(subtitle_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return []


def save_subtitles(subtitle_file: str, subtitles: List[dict]):
    """Save subtitles to JSON file."""
    subtitle_path = SUBTITLE_DIR / subtitle_file
    with open(subtitle_path, "w", encoding="utf-8") as f:
        json.dump(subtitles, f, indent=2, ensure_ascii=False)


# ====================
# API Endpoints
# ====================

@app.get("/")
async def root():
    """Health check endpoint."""
    return {"status": "ok", "message": "Language Learning App API"}


@app.get("/api/projects")
async def get_projects():
    """Get all projects."""
    return load_projects()


@app.get("/api/project/{project_id}")
async def get_project(project_id: str, target_lang: Optional[str] = None):
    """Get a specific project with its subtitles for a given language."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Load subtitles for requested language or first available
    subtitles = []
    available_languages = list(project.get("subtitles", {}).keys())
    
    if available_languages:
        # Use requested language or first available
        lang = target_lang if target_lang in available_languages else available_languages[0]
        subtitle_file = project["subtitles"].get(lang)
        if subtitle_file:
            subtitles = load_subtitles(subtitle_file)
    
    return {
        **project,
        "subtitle_data": subtitles,  # Actual subtitle content
        "available_languages": available_languages,
        "current_language": lang if available_languages else None
    }


@app.post("/api/import-video")
async def import_video(project: ProjectCreate):
    """Import a video file and create a new project."""
    # Strip quotes if the user pasted "Copy as path" from Windows
    source_path = project.source_path.strip('"').strip("'")
    
    print(f"Attempting to import video at: {source_path}")
    
    # Validate file exists
    if not os.path.exists(source_path):
        raise HTTPException(status_code=400, detail=f"Video file not found at: {source_path}")
    
    # Check file extension
    valid_extensions = {".mp4", ".mkv", ".avi", ".mov", ".webm"}
    # Check if path ends with any of the valid extensions (case insensitive)
    if not any(source_path.lower().endswith(ext) for ext in valid_extensions):
        raise HTTPException(status_code=400, detail=f"Invalid video format or extension not found. Path: {source_path}")
    
    # Create project with new multi-language structure
    project_id = str(uuid.uuid4())[:8]
    
    # Initialize subtitles dict with pending translations
    subtitles = {}
    for lang in project.target_languages:
        subtitles[lang] = None  # Will be filled after processing
    
    new_project = {
        "id": project_id,
        "title": project.title,
        "type": "video",
        "source_path": source_path,
        "source_lang": project.source_lang,
        "subtitles": subtitles,
        "status": "imported",
        "created_at": datetime.now().isoformat()
    }
    
    projects = load_projects()
    projects.append(new_project)
    save_projects(projects)
    
    return new_project


@app.post("/api/import-text")
async def import_text(text_import: TextImport, background_tasks: BackgroundTasks):
    """Import text content and process it."""
    # Create project
    project_id = str(uuid.uuid4())[:8]
    
    # Initialize subtitles dict with pending translations
    subtitles = {}
    for lang in text_import.target_languages:
        subtitles[lang] = None
    
    new_project = {
        "id": project_id,
        "title": text_import.title,
        "type": "text",
        "source_path": "",
        "source_lang": text_import.source_lang,
        "subtitles": subtitles,
        "status": "processing",
        "created_at": datetime.now().isoformat()
    }
    
    projects = load_projects()
    projects.append(new_project)
    save_projects(projects)
    
    # Process text in background
    background_tasks.add_task(
        process_text,
        project_id,
        text_import.content,
        text_import.source_lang,
        text_import.target_languages
    )
    
    return new_project


async def process_text(
    project_id: str,
    content: str,
    source_lang: str,
    target_languages: List[str]
):
    """Process text content: split into lines and translate to all target languages."""
    try:
        # Split into sentences/lines
        # Split by newlines first, then by sentence terminators to avoid huge blocks
        raw_lines = content.split("\n")
        lines = []
        for raw_line in raw_lines:
            if not raw_line.strip():
                continue
            # Split by ., !, ? followed by whitespace
            sentences = re.split(r'(?<=[.!?])\s+', raw_line.strip())
            lines.extend([s.strip() for s in sentences if s.strip()])
        
        # Convert to subtitle format (base)
        base_subtitles = []
        for i, line in enumerate(lines):
            words = []
            for word in line.split():
                words.append({
                    "text": word,
                    "start": 0,
                    "end": 0
                })
            
            base_subtitles.append({
                "id": i + 1,
                "start_time": 0,
                "end_time": 0,
                "text": line,
                "translation": "",
                "words": words
            })
        
        # Save base transcript (source language)
        base_file = f"text_{project_id}_transcript.json"
        save_subtitles(base_file, base_subtitles)
        
        # Translate to each target language
        subtitles_dict = {}
        for target_lang in target_languages:
            translated = await translation_service.translate_subtitles(
                [s.copy() for s in base_subtitles], source_lang, target_lang
            )
            
            subtitle_file = f"text_{project_id}_{target_lang}.json"
            save_subtitles(subtitle_file, translated)
            subtitles_dict[target_lang] = subtitle_file
        
        # Update project status
        update_project(project_id, {
            "status": "ready",
            "subtitles": subtitles_dict
        })
        
    except Exception as e:
        print(f"Text processing error: {e}")
        update_project(project_id, {"status": "error"})


@app.post("/api/process-video/{project_id}")
async def process_video(project_id: str, background_tasks: BackgroundTasks):
    """Process a video: extract audio, transcribe, and translate to all target languages."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    if project["type"] != "video":
        raise HTTPException(status_code=400, detail="Project is not a video")
    
    # Get target languages from subtitles dict
    target_languages = list(project.get("subtitles", {}).keys())
    if not target_languages:
        raise HTTPException(status_code=400, detail="No target languages specified")
    
    # Update status
    update_project(project_id, {"status": "processing"})
    
    # Process in background
    background_tasks.add_task(
        process_video_task,
        project_id,
        project["source_path"],
        project["source_lang"],
        target_languages
    )
    
    return {"message": "Processing started", "project_id": project_id}


async def process_video_task(
    project_id: str,
    video_path: str,
    source_lang: str,
    target_languages: List[str]
):
    """Background task to process a video with multiple translations."""
    try:
        # Step 1: Extract audio
        audio_path = str(TEMP_DIR / f"{project_id}.mp3")
        print(f"Extracting audio from {video_path}...")
        
        if not extract_audio(video_path, audio_path):
            update_project(project_id, {"status": "error"})
            return
        
        # Step 2: Transcribe with AssemblyAI
        print("Transcribing audio...")
        transcript = await ai_service.transcribe_audio(audio_path, source_lang)
        
        if not transcript:
            update_project(project_id, {"status": "error"})
            return
        
        # Step 3: Parse transcript to subtitles (base transcript)
        base_subtitles = ai_service.parse_transcript_to_subtitles(transcript)
        
        # Save base transcript (source language)
        base_file = f"video_{project_id}_transcript.json"
        save_subtitles(base_file, base_subtitles)
        
        # Step 4: Translate to each target language
        subtitles_dict = {}
        for target_lang in target_languages:
            print(f"Translating subtitles to {target_lang}...")
            translated = await translation_service.translate_subtitles(
                base_subtitles.copy(), source_lang, target_lang
            )
            
            subtitle_file = f"video_{project_id}_{target_lang}.json"
            save_subtitles(subtitle_file, translated)
            subtitles_dict[target_lang] = subtitle_file
        
        # Step 5: Update project with all subtitle files
        update_project(project_id, {
            "status": "ready",
            "subtitles": subtitles_dict
        })
        
        # Clean up temp audio file
        try:
            os.remove(audio_path)
        except:
            pass
        
        print(f"Project {project_id} processing complete!")
        
    except Exception as e:
        print(f"Video processing error: {e}")
        update_project(project_id, {"status": "error"})


@app.post("/api/project/{project_id}/add-translation")
async def add_translation(project_id: str, request: AddTranslationRequest, background_tasks: BackgroundTasks):
    """Add a new translation language to an existing project."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    if project["status"] != "ready":
        raise HTTPException(status_code=400, detail="Project must be fully processed before adding translations")
    
    target_lang = request.target_lang
    
    # Check if translation already exists
    if target_lang in project.get("subtitles", {}):
        raise HTTPException(status_code=400, detail=f"Translation for {target_lang} already exists")
    
    # Mark as processing this new language
    subtitles = project.get("subtitles", {})
    subtitles[target_lang] = None  # Pending
    update_project(project_id, {"subtitles": subtitles, "status": "processing"})
    
    # Process in background
    background_tasks.add_task(
        add_translation_task,
        project_id,
        project["type"],
        project["source_lang"],
        target_lang
    )
    
    return {"message": f"Adding {target_lang} translation", "project_id": project_id}


async def add_translation_task(project_id: str, project_type: str, source_lang: str, target_lang: str):
    """Background task to add a new translation to existing project."""
    try:
        # Determine file prefix
        prefix = "video" if project_type == "video" else "text"
        
        # Find the base transcript file
        base_file = f"{prefix}_{project_id}_transcript.json"
        base_subtitles = load_subtitles(base_file)
        
        if not base_subtitles:
            print(f"Base transcript not found for project {project_id}")
            update_project(project_id, {"status": "error"})
            return
        
        # Translate to target language
        print(f"Translating subtitles to {target_lang}...")
        translated = await translation_service.translate_subtitles(
            base_subtitles.copy(), source_lang, target_lang
        )
        
        subtitle_file = f"{prefix}_{project_id}_{target_lang}.json"
        save_subtitles(subtitle_file, translated)
        
        # Update project
        project = get_project_by_id(project_id)
        subtitles = project.get("subtitles", {})
        subtitles[target_lang] = subtitle_file
        
        update_project(project_id, {
            "status": "ready",
            "subtitles": subtitles
        })
        
        print(f"Translation to {target_lang} complete for project {project_id}")
        
    except Exception as e:
        print(f"Translation error: {e}")
        update_project(project_id, {"status": "ready"})  # Keep ready, just this translation failed


@app.get("/api/video/{project_id}")
async def stream_video(project_id: str):
    """Stream video file with Range request support."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    video_path = project["source_path"]
    if not os.path.exists(video_path):
        raise HTTPException(status_code=404, detail="Video file not found")
    
    # Detect media type based on extension
    ext = video_path.lower().split('.')[-1]
    media_types = {
        'mp4': 'video/mp4',
        'mkv': 'video/x-matroska',
        'webm': 'video/webm',
        'avi': 'video/x-msvideo',
        'mov': 'video/quicktime',
    }
    media_type = media_types.get(ext, 'video/mp4')
    
    # Return the file directly (FastAPI handles Range requests)
    return FileResponse(
        video_path,
        media_type=media_type,
        filename=os.path.basename(video_path)
    )


@app.post("/api/project/{project_id}/convert-to-mp4")
async def convert_to_mp4(project_id: str, background_tasks: BackgroundTasks):
    """Convert a video to MP4 format and create a new project entry."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    if project["type"] != "video":
        raise HTTPException(status_code=400, detail="Only video projects can be converted")
    
    source_path = project["source_path"]
    if source_path.lower().endswith('.mp4'):
        raise HTTPException(status_code=400, detail="Video is already MP4")
    
    if not os.path.exists(source_path):
        raise HTTPException(status_code=404, detail="Source video file not found")
    
    # Create new project for converted video
    new_id = str(uuid.uuid4())[:8]
    base_name = os.path.splitext(os.path.basename(source_path))[0]
    output_path = os.path.join(os.path.dirname(source_path), f"{base_name}_converted.mp4")
    
    new_project = {
        "id": new_id,
        "title": f"{project['title']} (MP4)",
        "type": "video",
        "source_path": output_path,
        "source_lang": project["source_lang"],
        "subtitles": {},
        "status": "converting",
        "created_at": datetime.now().isoformat(),
    }
    
    projects = load_projects()
    projects.append(new_project)
    save_projects(projects)
    
    # Initialize conversion tracking
    active_conversions[new_id] = {"process": None, "progress": 0, "cancelled": False}
    
    # Start conversion in background
    background_tasks.add_task(convert_video_task, new_id, source_path, output_path, project)
    
    return {"message": "Conversion started", "new_project_id": new_id}


@app.get("/api/project/{project_id}/conversion-status")
async def get_conversion_status(project_id: str):
    """Get the current conversion progress for a project."""
    if project_id in active_conversions:
        return {
            "converting": True,
            "progress": active_conversions[project_id]["progress"],
            "cancelled": active_conversions[project_id]["cancelled"]
        }
    
    # Check project status
    project = get_project_by_id(project_id)
    if project:
        return {
            "converting": project["status"] == "converting",
            "progress": 100 if project["status"] == "ready" else 0,
            "status": project["status"]
        }
    
    return {"converting": False, "progress": 0}


@app.post("/api/project/{project_id}/cancel-conversion")
async def cancel_conversion(project_id: str):
    """Cancel an active conversion."""
    if project_id not in active_conversions:
        raise HTTPException(status_code=404, detail="No active conversion found")
    
    active_conversions[project_id]["cancelled"] = True
    process = active_conversions[project_id].get("process")
    if process:
        try:
            process.terminate()
        except:
            pass
    
    # Update project status
    update_project(project_id, {"status": "error"})
    
    return {"message": "Conversion cancelled"}


def convert_video_task(project_id: str, source_path: str, output_path: str, original_project: dict):
    """Background task to convert video to MP4 using FFmpeg with progress tracking."""
    try:
        print(f"Starting conversion: {source_path} -> {output_path}")
        
        # First get video duration for progress calculation
        probe_cmd = ["ffprobe", "-v", "error", "-show_entries", "format=duration", 
                     "-of", "default=noprint_wrappers=1:nokey=1", source_path]
        try:
            duration_result = subprocess.run(probe_cmd, capture_output=True, text=True)
            total_duration = float(duration_result.stdout.strip())
        except:
            total_duration = 0
        
        # Use FFmpeg with progress output
        cmd = [
            "ffmpeg", "-i", source_path,
            "-c:v", "libx264", "-preset", "medium", "-crf", "23",
            "-c:a", "aac", "-b:a", "192k",
            "-progress", "pipe:1",  # Output progress to stdout
            "-y",  # Overwrite output
            output_path
        ]
        
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, 
                                   text=True, bufsize=1)
        active_conversions[project_id]["process"] = process
        
        # Read progress from stdout
        current_time = 0
        for line in iter(process.stdout.readline, ''):
            if active_conversions.get(project_id, {}).get("cancelled", False):
                process.terminate()
                break
            
            if line.startswith("out_time_ms="):
                try:
                    time_ms = int(line.split("=")[1].strip())
                    current_time = time_ms / 1000000  # Convert to seconds
                    if total_duration > 0:
                        progress = min(int((current_time / total_duration) * 100), 99)
                        active_conversions[project_id]["progress"] = progress
                except:
                    pass
            elif line.startswith("progress=end"):
                active_conversions[project_id]["progress"] = 100
                break
        
        process.wait()
        
        # Check if cancelled
        if active_conversions.get(project_id, {}).get("cancelled", False):
            print(f"Conversion cancelled: {project_id}")
            # Clean up partial file
            if os.path.exists(output_path):
                try:
                    os.remove(output_path)
                except:
                    pass
            return
        
        if process.returncode != 0:
            stderr = process.stderr.read() if process.stderr else ""
            print(f"FFmpeg error: {stderr}")
            update_project(project_id, {"status": "error"})
            return
        
        # Copy subtitle files from original project
        subtitles = {}
        for lang, file in original_project.get("subtitles", {}).items():
            if file:
                subtitles[lang] = file
        
        update_project(project_id, {
            "status": "ready",
            "subtitles": subtitles
        })
        
        print(f"Conversion complete: {output_path}")
        
    except Exception as e:
        print(f"Conversion error: {e}")
        update_project(project_id, {"status": "error"})
    finally:
        # Clean up tracking
        if project_id in active_conversions:
            del active_conversions[project_id]


@app.post("/api/translate-word")
async def translate_word(request: WordTranslateRequest):
    """Translate a single word for the word popup feature."""
    translation = await translation_service.translate_text(
        request.word,
        request.source_lang,
        request.target_lang
    )
    return {"word": request.word, "translation": translation or ""}


@app.delete("/api/project/{project_id}")
async def delete_project(project_id: str):
    """Delete a project and its associated files."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Delete subtitle file if exists
    if project.get("subtitle_file"):
        subtitle_path = SUBTITLE_DIR / project["subtitle_file"]
        if subtitle_path.exists():
            os.remove(subtitle_path)
    
    # Remove from projects list
    projects = load_projects()
    projects = [p for p in projects if p["id"] != project_id]
    save_projects(projects)
    
    return {"message": "Project deleted", "project_id": project_id}


@app.get("/api/project/{project_id}/status")
async def get_project_status(project_id: str):
    """Get the processing status of a project."""
    project = get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    return {"id": project_id, "status": project["status"]}


# ====================
# Settings Endpoints
# ====================

class ApiKeysUpdate(BaseModel):
    assemblyai_key: str
    deepl_key: str


def load_env_file() -> dict:
    """Load the .env file as a dictionary."""
    env_path = BASE_DIR / ".env"
    env_vars = {}
    if env_path.exists():
        with open(env_path, "r") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, value = line.split("=", 1)
                    env_vars[key.strip()] = value.strip()
    return env_vars


def save_env_file(env_vars: dict):
    """Save the dictionary to .env file."""
    env_path = BASE_DIR / ".env"
    lines = [
        "# API Keys - Language Learning App",
        "",
        "# AssemblyAI - Get your free key at https://www.assemblyai.com/",
        f"ASSEMBLYAI_API_KEY={env_vars.get('ASSEMBLYAI_API_KEY', '')}",
        "",
        "# DeepL - Get your free key at https://www.deepl.com/pro-api",
        f"DEEPL_API_KEY={env_vars.get('DEEPL_API_KEY', '')}",
        "",
    ]
    with open(env_path, "w") as f:
        f.write("\n".join(lines))


@app.get("/api/settings/keys")
async def get_api_keys():
    """Get current API keys (masked for security)."""
    env_vars = load_env_file()
    
    assemblyai_key = env_vars.get("ASSEMBLYAI_API_KEY", "")
    deepl_key = env_vars.get("DEEPL_API_KEY", "")
    
    # Mask the keys for display (show only last 4 characters)
    def mask_key(key: str) -> str:
        if len(key) > 8:
            return "•" * (len(key) - 4) + key[-4:]
        return key
    
    return {
        "assemblyai_key": mask_key(assemblyai_key) if assemblyai_key else "",
        "deepl_key": mask_key(deepl_key) if deepl_key else "",
        "has_assemblyai": bool(assemblyai_key),
        "has_deepl": bool(deepl_key),
    }


@app.post("/api/settings/keys")
async def save_api_keys(keys: ApiKeysUpdate):
    """Save API keys to .env file."""
    env_vars = load_env_file()
    
    # Only update if new value is provided (not masked)
    if keys.assemblyai_key and not keys.assemblyai_key.startswith("•"):
        env_vars["ASSEMBLYAI_API_KEY"] = keys.assemblyai_key
    
    if keys.deepl_key and not keys.deepl_key.startswith("•"):
        env_vars["DEEPL_API_KEY"] = keys.deepl_key
    
    save_env_file(env_vars)
    
    # Reload environment variables
    load_dotenv(override=True)
    
    return {"message": "API keys saved successfully"}


# ====================
# Run with: uvicorn main:app --reload --port 8000
# ====================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)

