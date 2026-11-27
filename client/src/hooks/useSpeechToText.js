import { useCallback, useEffect, useRef, useState } from 'react'
import { recordingsService } from '../services/recordings.js'
import { SOURCE_LANGUAGES, WS_BASE_URL } from '../utils/constants.js'

function getRecognitionCtor() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

function getPreferredMimeType() {
  if (typeof MediaRecorder === 'undefined') return ''
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || ''
}

function downsampleToInt16Pcm(float32Buffer, inputRate, targetRate = 16000) {
  if (inputRate === targetRate) {
    const pcm = new Int16Array(float32Buffer.length)
    for (let i = 0; i < float32Buffer.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, float32Buffer[i]))
      pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    }
    return pcm.buffer
  }

  const ratio = inputRate / targetRate
  const outputLength = Math.max(1, Math.floor(float32Buffer.length / ratio))
  const pcm = new Int16Array(outputLength)
  let offsetResult = 0
  let offsetBuffer = 0

  while (offsetResult < outputLength) {
    const nextOffsetBuffer = Math.min(float32Buffer.length, Math.round((offsetResult + 1) * ratio))
    let sum = 0
    let count = 0
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      sum += float32Buffer[i]
      count += 1
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, sum / count)) : 0
    pcm[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    offsetResult += 1
    offsetBuffer = nextOffsetBuffer
  }

  return pcm.buffer
}

function resolveBrowserLocale(languageId) {
  if (!languageId || languageId === 'auto') {
    return navigator.language || 'en-US'
  }
  const found = SOURCE_LANGUAGES.find((item) => item.id === languageId)
  return found?.locale && found.locale !== 'auto' ? found.locale : languageId
}

export function useSpeechToText({ languageId = 'auto', mode = 'VERBATIM', geminiConfigured = false } = {}) {
  const Recognition = getRecognitionCtor()
  const supportsMediaRecorder = Boolean(navigator.mediaDevices?.getUserMedia)

  const [isListening, setIsListening] = useState(false)
  const [finalText, setFinalText] = useState('')
  const [interimText, setInterimText] = useState('')
  const [detectedLanguage, setDetectedLanguage] = useState('')
  const [error, setError] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [levels, setLevels] = useState(() => Array(20).fill(8))
  const [engine, setEngine] = useState(geminiConfigured ? 'gemini-live' : 'browser-fallback')
  const [recordedBlob, setRecordedBlob] = useState(null)
  const [recordedMimeType, setRecordedMimeType] = useState('')

  const recognitionRef = useRef(null)
  const wsRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const processorRef = useRef(null)
  const silenceGainRef = useRef(null)
  const streamRef = useRef(null)
  const audioCtxRef = useRef(null)
  const analyserRef = useRef(null)
  const rafRef = useRef(0)
  const timerRef = useRef(0)
  const startedAtRef = useRef(0)
  const elapsedRef = useRef(0)
  const shouldListenRef = useRef(false)
  const langRef = useRef(languageId)
  const modeRef = useRef(mode)

  langRef.current = languageId
  modeRef.current = mode

  useEffect(() => {
    if (!isListening) {
      setEngine(geminiConfigured ? 'gemini-live' : Recognition ? 'browser-fallback' : 'gemini-batch')
    }
  }, [geminiConfigured, Recognition, isListening])

  const stopAudioPipeline = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current.onaudioprocess = null
      processorRef.current = null
    }
    if (silenceGainRef.current) {
      silenceGainRef.current.disconnect()
      silenceGainRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {}
    }
    mediaRecorderRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    analyserRef.current = null
    setLevels(Array(20).fill(8))
  }, [])

  const tickVisualizer = useCallback(() => {
    const analyser = analyserRef.current
    if (!analyser) return
    const data = new Uint8Array(analyser.frequencyBinCount)
    analyser.getByteFrequencyData(data)
    const bars = 20
    const slice = Math.max(1, Math.floor(data.length / bars))
    const next = Array.from({ length: bars }, (_, i) => {
      let sum = 0
      for (let j = 0; j < slice; j += 1) sum += data[i * slice + j]
      return 8 + (sum / slice / 255) * 92
    })
    setLevels(next)
    rafRef.current = requestAnimationFrame(tickVisualizer)
  }, [])

  const stop = useCallback(() => {
    shouldListenRef.current = false
    clearInterval(timerRef.current)

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end' }))
        }
        wsRef.current.close(1000, 'Stopped by user')
      } catch {}
      wsRef.current = null
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {}
      recognitionRef.current = null
    }

    stopAudioPipeline()
    setIsListening(false)
    setInterimText('')
  }, [stopAudioPipeline])

  const startBrowserRecognition = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor) return false

    const recognition = new Ctor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = resolveBrowserLocale(langRef.current)
    recognition.maxAlternatives = 1

    recognition.onresult = (event) => {
      let interim = ''
      let finals = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript ?? ''
        if (event.results[i].isFinal) finals += `${piece} `
        else interim += piece
      }
      if (finals) {
        setFinalText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${finals}`.replace(/\s+/g, ' '))
      }
      setInterimText(interim)
    }

    recognition.onerror = (event) => {
      if (event.error === 'aborted' || event.error === 'no-speech') return
      if (event.error === 'not-allowed') {
        setError('Microphone permission was blocked.')
        stop()
        return
      }
      setError('Could not hear clearly. Check the microphone and try again.')
    }

    recognition.onend = () => {
      if (shouldListenRef.current) {
        try {
          recognition.lang = resolveBrowserLocale(langRef.current)
          recognition.start()
        } catch {}
      }
    }

    recognitionRef.current = recognition
    recognition.start()
    setEngine('browser-fallback')
    return true
  }, [stop])

  const start = useCallback(async () => {
    if (!supportsMediaRecorder) {
      setError('Microphone recording is not supported in this browser.')
      return
    }

    setError('')
    setRecordedBlob(null)
    setRecordedMimeType('')
    chunksRef.current = []

    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      shouldListenRef.current = false
      setError('Microphone access is needed. Allow it in the browser, then try again.')
      return
    }

    shouldListenRef.current = true
    streamRef.current = stream

    const ctx = new AudioContext()
    audioCtxRef.current = ctx
    const source = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 128
    source.connect(analyser)
    analyserRef.current = analyser
    tickVisualizer()

    if (typeof MediaRecorder !== 'undefined') {
      const mimeType = getPreferredMimeType()
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }
      recorder.onstop = () => {
        if (chunksRef.current.length > 0) {
          const finalMime = recorder.mimeType || mimeType || 'audio/webm'
          setRecordedBlob(new Blob(chunksRef.current, { type: finalMime }))
          setRecordedMimeType(finalMime)
        }
      }
      recorder.start(500)
      mediaRecorderRef.current = recorder
    }

    if (geminiConfigured) {
      let wsProtocols
      try {
        const tokenResponse = await recordingsService.getWsToken()
        const wsToken = tokenResponse?.data?.wsToken
        if (wsToken) wsProtocols = ['stt-auth', wsToken]
      } catch {}

      if (!shouldListenRef.current) return

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsBase = WS_BASE_URL || `${protocol}//${window.location.host}`
      const wsUrl = `${wsBase}/ws/transcribe?language=${encodeURIComponent(
        langRef.current,
      )}&mode=${encodeURIComponent(modeRef.current)}`

      const ws = wsProtocols ? new WebSocket(wsUrl, wsProtocols) : new WebSocket(wsUrl)
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws
      setEngine('gemini-live')

      const processor = ctx.createScriptProcessor(4096, 1, 1)
      const silenceGain = ctx.createGain()
      silenceGain.gain.value = 0
      processor.onaudioprocess = (event) => {
        if (!shouldListenRef.current || ws.readyState !== WebSocket.OPEN) return
        const input = event.inputBuffer.getChannelData(0)
        ws.send(downsampleToInt16Pcm(input, ctx.sampleRate, 16000))
      }
      source.connect(processor)
      processor.connect(silenceGain)
      silenceGain.connect(ctx.destination)
      processorRef.current = processor
      silenceGainRef.current = silenceGain

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          if (payload.type === 'transcript' && payload.text) {
            if (payload.languageCode) setDetectedLanguage(payload.languageCode)
            if (payload.isFinal) {
              setFinalText((prev) =>
                `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${payload.text}`.replace(/\s+/g, ' '),
              )
              setInterimText('')
            } else {
              setInterimText(payload.text)
            }
          } else if (payload.type === 'error') {
            setError(payload.message || 'Live transcription error.')
          }
        } catch {}
      }

      ws.onerror = () => {
        if (shouldListenRef.current) {
          setError('Live WebSocket error. Recording locally to transcribe when stopped.')
        }
      }
    } else if (!startBrowserRecognition()) {
      setEngine('gemini-batch')
      setError('Live speech transcription is unavailable in this browser.')
    }

    startedAtRef.current = Date.now() - elapsedRef.current * 1000
    timerRef.current = setInterval(() => {
      elapsedRef.current = Math.floor((Date.now() - startedAtRef.current) / 1000)
      setElapsed(elapsedRef.current)
    }, 250)
    setIsListening(true)
  }, [geminiConfigured, startBrowserRecognition, supportsMediaRecorder, tickVisualizer])

  const toggle = useCallback(() => {
    if (isListening) stop()
    else start()
  }, [isListening, start, stop])

  const reset = useCallback(() => {
    stop()
    setFinalText('')
    setInterimText('')
    setDetectedLanguage('')
    setRecordedBlob(null)
    setRecordedMimeType('')
    setElapsed(0)
    elapsedRef.current = 0
    startedAtRef.current = 0
    setError('')
  }, [stop])

  useEffect(() => () => stop(), [stop])

  useEffect(() => {
    if (!isListening || !recognitionRef.current) return
    try {
      recognitionRef.current.stop()
    } catch {}
  }, [languageId, isListening])

  return {
    isSupported: supportsMediaRecorder || Boolean(Recognition),
    isListening,
    engine,
    finalText,
    interimText,
    detectedLanguage,
    error,
    elapsed,
    levels,
    recordedBlob,
    recordedMimeType,
    start,
    stop,
    toggle,
    reset,
    setFinalText,
    setDetectedLanguage,
    setError,
  }
}
