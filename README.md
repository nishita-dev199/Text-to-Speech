# Speak the TEXT

A full-stack multilingual speech-to-text, audio transcription, and live translation web application built with React, Node.js, Express, PostgreSQL, WebSockets, and Google Gemini.

## Features

### 1. Live Speech-to-Text Streaming
- Streams microphone audio from the browser over WebSockets to the backend server for real-time speech recognition.
- Displays interim words live as you speak and commits finalized phrases into the transcript editor.
- Renders a 20-bar real-time frequency waveform using the Web Audio API (`AudioContext` and `AnalyserNode`).
- Records microphone audio via `MediaRecorder` so audio can be saved with its transcript or processed in batch if live streaming produces no text.
- Includes a browser `SpeechRecognition` fallback when server-side speech credentials are not configured.
- Supports keyboard shortcut `M` to toggle the microphone.

### 2. Audio File Upload and Batch Transcription
- Accepts pre-recorded audio files (`MP3`, `WAV`, `WEBM`, `OGG`, `M4A`, `FLAC`, `AAC`, `OPUS`) via multipart upload.
- Automatically handles both smaller inline uploads and larger files via the provider Files API with post-processing cleanup.
- Extracts word-level timestamps and groups them into structured transcript segments.

### 3. Multilingual Recognition and Live Translation
- Supports automatic language detection across 85+ languages and mid-sentence code-switching, alongside explicit selection across 16 languages (English, Hindi, Spanish, French, German, Japanese, Chinese, Arabic, Portuguese, Korean, Russian, Italian, Bengali, Tamil, Telugu, and Marathi).
- Debounces transcript updates (`650 ms`) and translates text on the server with structured JSON output.
- Uses `AbortController` and request sequence tracking so out-of-order network responses never overwrite newer text.
- Provides a one-click language swap button and an option to disable translation for transcript-only sessions.

### 4. Transcription Modes and Speaker Diarization
- **Verbatim mode**: Transcribes word-for-word, preserves filler words, and supports word timestamps and speaker diarization.
- **Smart cleanup mode**: Removes filler words and false starts, applies inline self-corrections, and formats punctuation.
- **Speaker labels (diarization)**: Identifies distinct speakers in multi-speaker uploaded recordings and displays them in a collapsible timestamped segments view.

### 5. Session History, Playback, and Export
- Persists recordings, transcripts, translations, and timestamped segments in PostgreSQL using relational tables and transactions, with an offline development fallback when PostgreSQL is unavailable.
- History drawer supports listing saved sessions, streaming saved audio playback, restoring sessions back into the editor, and deleting recordings along with their stored audio.
- Supports copying individual columns or combined text, downloading `.txt` files, and reading transcripts aloud via the browser Speech Synthesis API (`window.speechSynthesis`).

### 6. Security and Access Controls
- Keeps all AI API keys, database credentials, and external provider requests strictly on the server; the browser communicates only with its own origin API and WebSocket proxy.
- Protects API and WebSocket routes with signed `HttpOnly` session cookies and optional passcode gating for public deployments.
- Enforces request rate limiting, file type and size validation, UUID validation, and sanitized API responses and error handling.

## How It Works

1. **Client-Server Boundary**: The React frontend communicates only with its own origin (`/api` and `/ws`), keeping third-party AI calls and database access off the browser network layer.
2. **Session Flow**: On startup, the client checks health and session status. When passcode protection is disabled locally, the server initializes a session cookie automatically; when enabled, the UI presents an unlock prompt first.
3. **Live Microphone Pipeline**: Starting the mic activates `MediaRecorder`, `AnalyserNode` for the live waveform, and audio downsampling to 16 kHz Int16 PCM streamed over WebSockets to the backend live transcription relay.
4. **Audio Upload Pipeline**: Uploading an audio file or saving a recorded clip sends `multipart/form-data` to the API, which transcribes the audio, optionally translates it into the selected target language, and saves the recording, transcript, translation, and segments in a database transaction.
5. **Live Translation Pipeline**: As finalized text grows, `useLiveTranslation` sends debounced translation requests and updates the right-hand conversion column.

## Tech Stack

- **Frontend**: React 19, Vite 8, Tailwind CSS 4, `react-icons`, Web Audio API, `MediaRecorder`, Web Speech Synthesis API
- **Backend**: Node.js 22+, Express 5, `ws` (WebSocket), `multer`
- **AI**: Google GenAI SDK (`@google/genai`) with Gemini 3.5 transcription, live streaming, and translation models
- **Database**: PostgreSQL 17/19 (`pg`) with schema migrations, triggers, and cascade deletes
- **Testing**: Node.js built-in test runner (`node --test`)

## Project Structure

```text
speech_to_text/
├── client/
│   └── src/
│       ├── components/   # Layout, Card, RecorderPanel, LanguageToggle, TranscriptColumns, HistoryPanel
│       ├── hooks/        # useSpeechToText, useLiveTranslation, useHistory
│       ├── pages/        # HomePage
│       ├── services/     # HTTP client wrapper and API bindings
│       └── utils/        # Language constants and formatters
├── server/
│   ├── db/
│   │   └── schema.sql    # PostgreSQL schema, enums, indexes, and triggers
│   ├── src/
│   │   ├── config/       # Environment loading, pg Pool, supported languages
│   │   ├── controllers/  # HTTP route handlers
│   │   ├── middleware/   # Auth, rate limiting, upload handling, error middleware
│   │   ├── models/       # Parameterized SQL queries and local dev fallback
│   │   ├── routes/       # Express routers
│   │   ├── scripts/      # Migration and seed runners
│   │   ├── services/     # Speech-to-text, live WebSocket relay, translation services
│   │   └── utils/        # Shared error and logging helpers
│   └── tests/            # Unit and API integration tests
└── .env.example          # Environment configuration template
```

## Local Setup

1. Install dependencies from the repository root:

```bash
npm install
```

2. Create a root `.env` file from `.env.example` and configure your API key and database credentials:

```bash
cp .env.example .env
```

3. Apply the database schema:

```bash
npm run db:migrate
```

4. Start the client and server in development mode:

```bash
npm run dev
```

## Verification

- Run backend tests:

```bash
npm test
```

- Build the production frontend bundle:

```bash
npm run build
```
