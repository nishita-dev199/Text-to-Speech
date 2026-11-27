import { useCallback, useEffect, useRef, useState } from 'react'
import { recordingsService } from '../services/recordings.js'

export function useLiveTranslation(sourceText, sourceLanguage = 'auto', targetLanguage = 'hi') {
  const [translated, setTranslated] = useState('')
  const [detectedSourceLanguage, setDetectedSourceLanguage] = useState('')
  const [status, setStatus] = useState('idle')
  const [errorMessage, setErrorMessage] = useState('')

  const requestIdRef = useRef(0)
  const abortRef = useRef(null)
  const skipNextEffectRef = useRef(false)

  const cancelInFlight = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [])

  useEffect(() => {
    if (skipNextEffectRef.current) {
      skipNextEffectRef.current = false
      return undefined
    }

    const trimmed = sourceText.trim()
    if (!trimmed || !targetLanguage || targetLanguage === 'none') {
      cancelInFlight()
      setTranslated('')
      setDetectedSourceLanguage('')
      setErrorMessage('')
      setStatus('idle')
      return undefined
    }

    if (sourceLanguage !== 'auto' && sourceLanguage === targetLanguage) {
      cancelInFlight()
      setTranslated(trimmed)
      setDetectedSourceLanguage(sourceLanguage)
      setErrorMessage('')
      setStatus('ready')
      return undefined
    }

    const currentRequestId = requestIdRef.current + 1
    requestIdRef.current = currentRequestId

    const timer = setTimeout(async () => {
      cancelInFlight()
      const controller = new AbortController()
      abortRef.current = controller
      setStatus('working')
      setErrorMessage('')

      try {
        const translationResponse = await recordingsService.translate(
          {
            text: trimmed,
            sourceLanguage,
            targetLanguage,
          },
          { signal: controller.signal },
        )

        if (requestIdRef.current !== currentRequestId) return

        setTranslated(translationResponse?.data?.translatedText ?? '')
        if (translationResponse?.data?.detectedSourceLanguage) {
          setDetectedSourceLanguage(translationResponse.data.detectedSourceLanguage)
        }
        setStatus('ready')
      } catch (error) {
        if (error.name === 'AbortError' || requestIdRef.current !== currentRequestId) return
        setErrorMessage(error.message || 'Translation failed')
        setStatus('error')
      }
    }, 650)

    return () => {
      clearTimeout(timer)
    }
  }, [sourceText, sourceLanguage, targetLanguage, cancelInFlight])

  useEffect(() => () => cancelInFlight(), [cancelInFlight])

  const reset = useCallback(() => {
    requestIdRef.current += 1
    cancelInFlight()
    setTranslated('')
    setDetectedSourceLanguage('')
    setErrorMessage('')
    setStatus('idle')
  }, [cancelInFlight])

  const hydrate = useCallback(
    (nextTranslated, detectedLang = '') => {
      requestIdRef.current += 1
      cancelInFlight()
      skipNextEffectRef.current = true
      setTranslated(nextTranslated || '')
      setDetectedSourceLanguage(detectedLang)
      setErrorMessage('')
      setStatus(nextTranslated ? 'ready' : 'idle')
    },
    [cancelInFlight],
  )

  return { translated, detectedSourceLanguage, status, errorMessage, reset, hydrate }
}
