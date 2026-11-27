import { useRef } from 'react'
import { LuUpload } from 'react-icons/lu'
import { formatDuration } from '../../utils/format.js'
import MicButton from './MicButton.jsx'
import Waveform from './Waveform.jsx'

export default function RecorderPanel({
  sourceLabel,
  isListening,
  isSupported,
  isUploading,
  geminiConfigured,
  engine,
  mode,
  diarization,
  elapsed,
  levels,
  error,
  onToggle,
  onModeChange,
  onDiarizationChange,
  onUploadFile,
}) {
  const fileInputRef = useRef(null)

  const statusText = isUploading
    ? 'Transcribing audio…'
    : isListening
      ? engine === 'gemini-live'
        ? `Listening live (${sourceLabel})…`
        : `Listening via browser fallback (${sourceLabel})…`
      : isSupported
        ? 'Ready when you are'
        : 'Audio capture unavailable'

  const handleFileChange = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onUploadFile(file)
  }

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${
            geminiConfigured ? 'bg-ink text-paper' : 'border border-ink/20 bg-paper/75 text-ink/75'
          }`}
        >
          {geminiConfigured ? 'Live Speech Connected' : 'API Key Missing (Fallback)'}
        </span>

        <div className="inline-flex rounded-full border border-ink/15 bg-paper/85 p-0.5 text-xs font-semibold shadow-sm">
          {['VERBATIM', 'SMART'].map((option) => (
            <button
              key={option}
              type="button"
              disabled={isListening || isUploading}
              onClick={() => onModeChange(option)}
              className={`rounded-full px-3 py-1 transition ${
                mode === option ? 'bg-ink text-paper' : 'text-ink/70 hover:text-ink'
              } disabled:opacity-50`}
            >
              {option === 'VERBATIM' ? 'Verbatim' : 'Smart cleanup'}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-paper/85 px-3 py-1 text-xs font-semibold text-ink/80 shadow-sm">
          <input
            type="checkbox"
            checked={diarization}
            disabled={isListening || isUploading || mode === 'SMART'}
            onChange={(event) => onDiarizationChange(event.target.checked)}
            className="accent-ink"
          />
          <span>Speaker labels</span>
        </label>
      </div>

      <MicButton isListening={isListening} onToggle={onToggle} disabled={!isSupported || isUploading} />

      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-ink/70">{statusText}</p>
        <p className="mt-1 font-display text-4xl tracking-[0.08em]">{formatDuration(elapsed)}</p>
      </div>

      <Waveform levels={levels} active={isListening} />

      <div className="flex flex-wrap items-center justify-center gap-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.webm,.ogg,.m4a,.flac,.aac"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={isListening || isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-paper px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink shadow-sm hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LuUpload className="h-3.5 w-3.5" />
          <span>{isUploading ? 'Processing audio…' : 'Upload audio file'}</span>
        </button>
      </div>

      {error && (
        <p className="max-w-lg rounded-2xl border border-ink/12 bg-paper/85 px-4 py-2 text-sm font-medium text-ink shadow-sm">
          {error}
        </p>
      )}

      <p className="max-w-md text-sm text-ink/60">
        Press the mic or <kbd className="rounded-md bg-ink/10 px-1.5 py-0.5 font-semibold">M</kbd> to speak in any
        language, or upload an audio file to transcribe.
      </p>
    </div>
  )
}
