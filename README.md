# 🌍 AI Language Learning App

A desktop application for immersive language learning through video and text content. Uses AI-powered transcription and translation to help you learn languages naturally.

![Electron](https://img.shields.io/badge/Electron-191970?style=flat&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat&logo=fastapi&logoColor=white)

## ✨ Features

### 📹 Video Learning
- Import videos in any format (MP4, MKV, AVI, MOV, WebM)
- AI-powered audio transcription using Gemini
- Real-time subtitle overlay with word-by-word timing
- Click any word to hear pronunciation and see translation
- Convert non-MP4 videos to MP4 for better compatibility

### 📖 Text Learning
- Import text content for interlinear reading
- Original text displayed with translations line-by-line
- Click any word for instant translation and TTS
- Sentence-level chunking for natural reading flow

### 🌐 Multi-Language Support
- Support for 13+ languages: English, German, French, Spanish, Italian, Portuguese, Dutch, Polish, Russian, Japanese, Chinese, Korean, Danish
- Add new translation languages on-demand
- Real-time translation status tracking

### ⚙️ Customization
- Adjustable subtitle size, position, and blur
- Customizable text and translation colors
- Line spacing controls
- Settings persist across sessions

## 🚀 Quick Start

### Prerequisites
- **Python 3.10+** with pip
- **Node.js 18+** with npm
- **FFmpeg** (for video processing and MP4 conversion)
- **Google Gemini API Key** (for AI transcription/translation)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd AI-Language-LearningApp
   ```

2. **Set up the Backend**
   ```bash
   cd backend
   python -m venv venv
   
   # Windows
   venv\Scripts\activate
   # Linux/Mac
   source venv/bin/activate
   
   pip install -r requirements.txt
   ```

3. **Configure API Key**
   ```bash
   # Create .env file in backend folder
   cp .env.example .env
   # Edit .env and add your Gemini API key
   ```

4. **Set up the Frontend**
   ```bash
   cd ../frontend
   npm install
   ```

### Running the App

1. **Start the Backend** (in one terminal)
   ```bash
   cd backend
   venv\Scripts\activate  # or source venv/bin/activate
   python -m uvicorn main:app --reload --port 8000
   ```

2. **Start the Electron App** (in another terminal)
   ```bash
   cd frontend
   npm run electron
   ```

## 📁 Project Structure

```
AI-Language-LearningApp/
├── backend/
│   ├── main.py              # FastAPI application
│   ├── services/
│   │   ├── ai_service.py    # Gemini AI integration
│   │   └── translation_service.py
│   ├── data/                # Generated data (gitignored)
│   │   ├── subtitles/       # Subtitle JSON files
│   │   └── projects.json    # Project metadata
│   ├── .env                 # API keys (gitignored)
│   └── requirements.txt
├── frontend/
│   ├── electron/            # Electron main process
│   ├── src/
│   │   ├── components/      # React components
│   │   ├── services/        # API client
│   │   └── hooks/           # Custom React hooks
│   └── package.json
└── .gitignore
```

## 🎮 Usage

### Importing Content

1. **Videos**: Click "Import Video" and enter the full file path
2. **Text**: Click "Import Text" and paste your content

### Learning Flow

1. Select source language (the language you're learning)
2. Select target language(s) for translations
3. Click "Process" to generate transcriptions
4. Open the project and start learning!

### Word Interaction

- **Click** any word to see its translation
- **🔊 Speak** button pronounces the word
- **⏱️ Jump** button (videos) seeks to that word's timestamp

## 🔧 Configuration

### Environment Variables

Create `backend/.env`:
```env
GEMINI_API_KEY=your_api_key_here
```

### FFmpeg Installation

**Windows:**
```bash
winget install ffmpeg
```

**Mac:**
```bash
brew install ffmpeg
```

**Linux:**
```bash
sudo apt install ffmpeg
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📄 License

This project is for educational purposes.
