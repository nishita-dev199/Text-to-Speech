import { useEffect, useMemo, useRef, useState } from 'react'
import { LuCopy, LuDownload, LuLock, LuSave, LuTrash2, LuVolume2 } from 'react-icons/lu'
import { Card } from '../components/common/index.js'
import { AppLayout } from '../components/layout/index.js'
import {
  HistoryPanel,
  LanguageToggle,
  RealtimeHistorySync,
  RecorderPanel,
  TranscriptColumns,
} from '../components/speech/index.js'
import { useHistory, useLiveTranslation, useSpeechToText } from '../hooks/index.js'
import { recordingsService } from '../services/recordings.js'
import { getLanguageLabel, normalizeLanguageId } from '../utils/constants.js'
import { countWords, downloadText } from '../utils/format.js'

function buildSessionSignature(sourceText, translatedText, targetLanguage, hasAudio) {
  return JSON.stringify([
    String(sourceText ?? '').trim(),
    String(translatedText ?? '').trim(),
    String(targetLanguage ?? 'none'),
    Boolean(hasAudio),
  ])
}

export default function HomePage() {
  const [sourceLanguage, setSourceLanguage] = useState('auto')
  const [targetLanguage, setTargetLanguage] = useState('hi')
  const [mode, setMode] = useState('VERBATIM')
  const [diarization, setDiarization] = useState(false)
  const [segments, setSegments] = useState([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [toast, setToast] = useState('')
  const [serverHealth, setServerHealth] = useState({
    geminiConfigured: false,
  })
  const [auth, setAuth] = useState({
    checked: false,
    authenticated: false,
    requiresPasscode: false,
  })
  const [passcode, setPasscode] = useState('')
  const [authError, setAuthError] = useState('')
  const [unlocking, setUnlocking] = useState(false)

  const toastTimerRef = useRef(0)
  const lastSavedSignatureRef = useRef('')
  const savedBlobRef = useRef(null)

  const speech = useSpeechToText({
    languageId: sourceLanguage,
    mode,
    geminiConfigured: serverHealth.geminiConfigured,
  })

  const translation = useLiveTranslation(speech.finalText, sourceLanguage, targetLanguage)
  const history = useHistory(auth.authenticated)

  const showToast = (message) => {
    window.clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2200)
  }

  useEffect(() => {
    let active = true
    Promise.all([recordingsService.getHealth(), recordingsService.getSession()])
      .then(([healthResponse, sessionResponse]) => {
        if (!active) return
        if (healthResponse?.data) {
          setServerHealth({
            geminiConfigured: Boolean(healthResponse.data.geminiConfigured),
          })
        }
        if (sessionResponse?.data) {
          setAuth({
            checked: true,
            authenticated: Boolean(sessionResponse.data.authenticated),
            requiresPasscode: Boolean(sessionResponse.data.requiresPasscode),
          })
        }
      })
      .catch(() => {
        if (active) setAuth({ checked: true, authenticated: true, requiresPasscode: false })
      })
    return () => {
      active = false
      window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const handleUnlock = async (event) => {
    event.preventDefault()
    setAuthError('')
    setUnlocking(true)
    try {
      const response = await recordingsService.unlockSession(passcode)
      if (response?.data?.authenticated) {
        setAuth({
          checked: true,
          authenticated: true,
          requiresPasscode: Boolean(response.data.requiresPasscode),
        })
        setPasscode('')
      }
    } catch (err) {
      setAuthError(err.message || 'Invalid passcode')
    } finally {
      setUnlocking(false)
    }
  }

  useEffect(() => {
    if (speech.isListening || !speech.recordedBlob) return
    if (speech.recordedBlob === savedBlobRef.current) return
    if (speech.finalText.trim() || !serverHealth.geminiConfigured) return

    let cancelled = false
    savedBlobRef.current = speech.recordedBlob
    setIsUploading(true)
    const ext = speech.recordedMimeType.includes('ogg')
      ? 'ogg'
      : speech.recordedMimeType.includes('mp4')
        ? 'm4a'
        : 'webm'

    const formData = new FormData()
    formData.append('audio', speech.recordedBlob, `mic-recording-${Date.now()}.${ext}`)
    formData.append('title', `Mic session (${new Date().toLocaleTimeString()})`)
    formData.append('language', sourceLanguage)
    formData.append('targetLanguage', targetLanguage)
    formData.append('mode', mode)
    formData.append('diarization', String(diarization && mode === 'VERBATIM'))
    formData.append('durationSeconds', String(speech.elapsed || 0))

    recordingsService
      .create(formData)
      .then((recordingResponse) => {
        if (cancelled || !recordingResponse?.data) return
        const record = recordingResponse.data
        const sourceText = record.transcript_text || ''
        const translatedText = record.translated_text || ''
        speech.setFinalText(sourceText)
        if (record.language) speech.setDetectedLanguage(record.language)
        setSegments(record.segments ?? [])
        if (translatedText) {
          translation.hydrate(translatedText, record.language, sourceText, targetLanguage)
        }
        savedBlobRef.current = speech.recordedBlob
        lastSavedSignatureRef.current = buildSessionSignature(
          sourceText,
          translatedText,
          targetLanguage,
          record.has_audio ?? true,
        )
        history.addRecord(record)
        showToast('Transcribed and saved')
      })
      .catch((err) => {
        if (!cancelled) {
          savedBlobRef.current = null
          speech.setError(err.message || 'Could not transcribe recorded audio.')
        }
      })
      .finally(() => {
        if (!cancelled) setIsUploading(false)
      })

    return () => {
      cancelled = true
    }
  }, [
    speech.isListening,
    speech.recordedBlob,
    speech.recordedMimeType,
    speech.finalText,
    speech.elapsed,
    serverHealth.geminiConfigured,
    sourceLanguage,
    targetLanguage,
    mode,
    diarization,
  ])

  const combined = useMemo(() => {
    const parts = [`Transcript (${getLanguageLabel(speech.detectedLanguage || sourceLanguage)})\n${speech.finalText.trim()}`]
    if (targetLanguage !== 'none') {
      parts.push(`${getLanguageLabel(targetLanguage)} conversion\n${translation.translated.trim()}`)
    }
    return parts.join('\n\n')
  }, [sourceLanguage, targetLanguage, speech.detectedLanguage, speech.finalText, translation.translated])

  const hasUnsavedSession = () => {
    if (!speech.finalText.trim() && !speech.recordedBlob) return false
    const hasNewBlob = Boolean(speech.recordedBlob && speech.recordedBlob !== savedBlobRef.current)
    if (hasNewBlob) return true
    const signature = buildSessionSignature(
      speech.finalText,
      translation.translated,
      targetLanguage,
      Boolean(speech.recordedBlob),
    )
    return lastSavedSignatureRef.current !== signature
  }

  const handleSave = async () => {
    if (isSaving || (!speech.finalText.trim() && !speech.recordedBlob)) return false
    if (!hasUnsavedSession()) {
      showToast('Already saved to recordings')
      return false
    }
    setIsSaving(true)
    try {
      const signature = buildSessionSignature(
        speech.finalText,
        translation.translated,
        targetLanguage,
        Boolean(speech.recordedBlob),
      )
      await history.saveSession({
        language: speech.detectedLanguage || sourceLanguage,
        targetLanguage,
        source: speech.finalText.trim(),
        translated: translation.translated.trim(),
        durationSeconds: speech.elapsed,
        audioBlob: speech.recordedBlob,
        mimeType: speech.recordedMimeType || 'audio/webm',
        mode,
      })
      savedBlobRef.current = speech.recordedBlob
      lastSavedSignatureRef.current = signature
      showToast('Saved to recordings')
      return true
    } catch (err) {
      showToast(err.message || 'Save failed')
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const handleClear = async () => {
    if (hasUnsavedSession()) {
      await handleSave()
    }
    savedBlobRef.current = null
    lastSavedSignatureRef.current = ''
    speech.reset()
    translation.reset()
    setSegments([])
  }

  const handleUploadFile = async (file) => {
    setIsUploading(true)
    speech.stop()
    speech.setError('')
    try {
      const formData = new FormData()
      formData.append('audio', file, file.name)
      formData.append('title', file.name)
      formData.append('language', sourceLanguage)
      formData.append('targetLanguage', targetLanguage)
      formData.append('mode', mode)
      formData.append('diarization', String(diarization && mode === 'VERBATIM'))

      const recordingResponse = await recordingsService.create(formData)
      const record = recordingResponse.data
      const sourceText = record.transcript_text || ''
      const translatedText = record.translated_text || ''
      speech.setFinalText(sourceText)
      if (record.language) speech.setDetectedLanguage(record.language)
      setSegments(record.segments ?? [])
      if (translatedText) {
        translation.hydrate(translatedText, record.language, sourceText, targetLanguage)
      } else {
        translation.reset()
      }
      savedBlobRef.current = null
      lastSavedSignatureRef.current = buildSessionSignature(
        sourceText,
        translatedText,
        targetLanguage,
        record.has_audio ?? true,
      )
      history.addRecord(record)
      showToast('Audio file transcribed')
    } catch (err) {
      speech.setError(err.message || 'Audio transcription failed')
    } finally {
      setIsUploading(false)
    }
  }

  const handleSwapLanguages = () => {
    if (sourceLanguage === 'auto' || targetLanguage === 'none') return
    const prevSource = sourceLanguage
    setSourceLanguage(targetLanguage)
    setTargetLanguage(prevSource)
  }

  const handleCopyAll = async () => {
    await navigator.clipboard.writeText(combined)
    showToast('Copied text')
  }

  const handleDownload = () => {
    downloadText(`speak-the-text-${Date.now()}.txt`, combined)
    showToast('Download started')
  }

  const handleSpeakBack = () => {
    if (!speech.finalText.trim() || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(speech.finalText.trim())
    const lang = speech.detectedLanguage || sourceLanguage
    if (lang && lang !== 'auto') utterance.lang = lang
    window.speechSynthesis.speak(utterance)
  }

  const restore = async (item) => {
    speech.stop()
    const full = (await history.loadRecord(item.id)) || item
    const normalizedSource = normalizeLanguageId(full.language)
    const nextTarget = full.targetLanguage || targetLanguage
    setSourceLanguage(normalizedSource && normalizedSource !== 'auto' ? normalizedSource : 'auto')
    if (full.targetLanguage) setTargetLanguage(full.targetLanguage)
    speech.setFinalText(full.source || '')
    speech.setDetectedLanguage(full.language || '')
    setSegments(full.segments ?? [])
    translation.hydrate(full.translated || '', full.language || '', full.source || '', nextTarget)
    savedBlobRef.current = null
    lastSavedSignatureRef.current = buildSessionSignature(
      full.source || '',
      full.translated || '',
      nextTarget,
      full.hasAudio,
    )
    setHistoryOpen(false)
  }

  const toggleListening = speech.toggle

  useEffect(() => {
    const onKey = (event) => {
      if (event.key.toLowerCase() !== 'm') return
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return
      }
      event.preventDefault()
      toggleListening()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleListening])

  useEffect(() => {
    const onHide = () => {
      if (speech.isListening) speech.stop()
    }
    window.addEventListener('pagehide', onHide)
    return () => window.removeEventListener('pagehide', onHide)
  }, [speech])

  return (
    <AppLayout onOpenHistory={() => setHistoryOpen(true)}>
      <RealtimeHistorySync
        enabled={auth.authenticated}
        onRows={history.syncFromRealtime}
        onStatusChange={history.setRealtimeStatus}
        onRegisterAwaitTxId={history.registerAwaitTxId}
      />
      {auth.checked && auth.requiresPasscode && !auth.authenticated ? (
        <section className="mx-auto mt-10 max-w-md">
          <Card
            title="Unlock Studio"
            description="Enter the access passcode to use live speech transcription and saved recordings."
            className="border-2 border-peach shadow-[0_24px_60px_rgba(17,17,17,0.12),0_10px_28px_rgba(244,124,118,0.24)]"
          >
            <form onSubmit={handleUnlock} className="mt-5 space-y-3">
              <div className="relative">
                <LuLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45" />
                <input
                  type="password"
                  value={passcode}
                  onChange={(event) => setPasscode(event.target.value)}
                  placeholder="Access passcode"
                  required
                  className="w-full rounded-full border border-ink/15 bg-mist py-2.5 pl-10 pr-4 text-sm font-medium text-ink outline-none focus:border-peach"
                />
              </div>
              {authError && <p className="text-xs font-semibold text-peach-deep">{authError}</p>}
              <button
                type="submit"
                disabled={unlocking}
                className="w-full rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-paper hover:bg-peach-deep disabled:opacity-50"
              >
                {unlocking ? 'Unlocking…' : 'Unlock'}
              </button>
            </form>
          </Card>
        </section>
      ) : (
        <>
      <section
        id="transcribe"
        className="relative overflow-hidden rounded-[36px] border border-peach-deep/25 bg-peach px-4 py-8 text-ink shadow-[0_24px_60px_rgba(228,94,88,0.22),0_12px_30px_rgba(17,17,17,0.08)] sm:px-8 sm:py-10 lg:px-12 lg:py-12"
      >
        <div className="float-orb pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-paper/25 blur-2xl" />
        <div
          className="float-orb pointer-events-none absolute bottom-8 left-8 h-24 w-24 rounded-full bg-ink/10 blur-xl"
          style={{ animationDelay: '1.4s' }}
        />

        <div className="relative flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.28em]">Multilingual Speech Studio</p>
            <LanguageToggle
              sourceLanguage={sourceLanguage}
              targetLanguage={targetLanguage}
              onSourceChange={setSourceLanguage}
              onTargetChange={setTargetLanguage}
              onSwap={handleSwapLanguages}
              disabled={speech.isListening || isUploading}
            />
          </div>
          <div className="max-w-xl">
            <h1 className="max-w-[14ch] text-4xl font-bold leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
              Where speech meets your page
            </h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-ink/75">
              Speak or upload audio in 85+ languages with automatic code-switching and live translation as you go.
            </p>
          </div>
        </div>

        <div className="relative mt-10 rounded-[32px] border border-paper/55 bg-paper/25 p-5 shadow-[0_16px_40px_rgba(17,17,17,0.08)] backdrop-blur-sm sm:p-8">
          <RecorderPanel
            sourceLabel={getLanguageLabel(sourceLanguage)}
            isListening={speech.isListening}
            isSupported={speech.isSupported}
            isUploading={isUploading}
            geminiConfigured={serverHealth.geminiConfigured}
            engine={speech.engine}
            mode={mode}
            diarization={diarization}
            elapsed={speech.elapsed}
            levels={speech.levels}
            error={speech.error}
            onToggle={speech.toggle}
            onModeChange={setMode}
            onDiarizationChange={setDiarization}
            onUploadFile={handleUploadFile}
          />
        </div>

        <div className="relative mt-6">
          <TranscriptColumns
            sourceLanguage={sourceLanguage}
            targetLanguage={targetLanguage}
            detectedLanguage={speech.detectedLanguage || translation.detectedSourceLanguage}
            sourceText={speech.finalText}
            interimText={speech.interimText}
            segments={segments}
            translated={translation.translated}
            translateStatus={translation.status}
            translateError={translation.errorMessage}
          />
        </div>

        <div className="relative mt-5 flex flex-wrap items-center gap-2">
          <Action icon={LuSave} label={isSaving ? 'Saving…' : 'Save session'} onClick={handleSave} disabled={isSaving} />
          <Action icon={LuCopy} label="Copy all" onClick={handleCopyAll} />
          <Action icon={LuDownload} label="Download" onClick={handleDownload} />
          <Action icon={LuVolume2} label="Read aloud" onClick={handleSpeakBack} />
          <Action icon={LuTrash2} label="Clear" onClick={handleClear} />
          <span className="w-full text-xs font-semibold uppercase tracking-[0.16em] text-ink/60 sm:ml-auto sm:w-auto">
            {countWords(speech.finalText)} words captured
          </span>
        </div>
      </section>

      <section id="tips" className="mt-8 space-y-3">
        <h2 className="px-1 text-2xl font-bold tracking-tight text-ink">Tips</h2>
        <Card
          title="Tips & Quick Guide"
          description="Get the best accuracy for live speech, audio uploads, and multilingual translation."
          className="border-2 border-peach shadow-[0_24px_60px_rgba(17,17,17,0.12),0_10px_28px_rgba(244,124,118,0.24)] sm:p-8"
        >
          <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-6 text-ink/75">
            <li>
              <span className="font-semibold text-ink">Auto-detect &amp; code-switching:</span> Leave{' '}
              <span className="font-semibold text-ink">Speak</span> on <span className="font-semibold text-ink">Auto-detect</span>{' '}
              to transcribe 85+ languages and mid-sentence language switches automatically.
            </li>
            <li>
              <span className="font-semibold text-ink">Upload or stream live:</span> Use the mic (or press{' '}
              <kbd className="rounded bg-mist px-1.5 py-0.5 text-xs font-semibold text-ink">M</kbd>) for live streaming,
              or upload audio files (MP3, WAV, WEBM, OGG, M4A) for batch transcription.
            </li>
            <li>
              <span className="font-semibold text-ink">Persisted recordings:</span> Click{' '}
              <span className="font-semibold text-ink">Save session</span> or{' '}
              <span className="font-semibold text-ink">Clear</span> to save transcripts, translations, and recorded audio
              in <span className="font-semibold text-ink">History</span>.
            </li>
            <li>
              <span className="font-semibold text-ink">Speaker labels (diarization):</span> Identifies who spoke when in
              multi-speaker recordings (meetings, interviews, podcasts). Available for uploaded audio in Verbatim mode.
              <div className="mt-1.5 space-y-1 rounded-2xl border border-ink/10 bg-mist px-3.5 py-2.5 text-xs leading-5 text-ink/80">
                <p>
                  <span className="font-semibold text-ink">[0:02] Speaker 1:</span> Welcome everyone, let&apos;s review
                  the release timeline.
                </p>
                <p>
                  <span className="font-semibold text-ink">[0:08] Speaker 2:</span> Sure, the backend API is ready
                  today.
                </p>
              </div>
            </li>
            <li>
              <span className="font-semibold text-ink">Verbatim vs. Smart cleanup:</span>{' '}
              <span className="font-semibold text-ink">Verbatim</span> keeps every word as spoken and supports timestamps
              &amp; speaker labels. <span className="font-semibold text-ink">Smart cleanup</span> removes filler words,
              fixes grammar, and applies self-corrections.
              <div className="mt-1.5 space-y-1 rounded-2xl border border-ink/10 bg-mist px-3.5 py-2.5 text-xs leading-5 text-ink/80">
                <p>
                  <span className="font-semibold text-ink">Spoken:</span> &ldquo;Um, let&apos;s meet Tuesday—oh wait,
                  no, make it Wednesday at 3 PM, uh, please.&rdquo;
                </p>
                <p>
                  <span className="font-semibold text-ink">Verbatim:</span> &ldquo;Um, let&apos;s meet Tuesday—oh wait,
                  no, make it Wednesday at 3 PM, uh, please.&rdquo;
                </p>
                <p>
                  <span className="font-semibold text-ink">Smart cleanup:</span> &ldquo;Let&apos;s meet Wednesday at 3
                  PM, please.&rdquo;
                </p>
              </div>
            </li>
          </ul>
        </Card>
      </section>

      <HistoryPanel
        open={historyOpen}
        items={history.items}
        loading={history.loading}
        realtimeStatus={history.realtimeStatus}
        onClose={() => setHistoryOpen(false)}
        onRestore={restore}
        onRemove={history.remove}
        onClear={history.clearAll}
      />

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper shadow-lg">
          {toast}
        </div>
      )}
        </>
      )}
    </AppLayout>
  )
}

function Action({ icon: Icon, label, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-ink hover:text-paper disabled:opacity-50"
    >
      {Icon && <Icon className="h-4 w-4" />}
      <span>{label}</span>
    </button>
  )
}
