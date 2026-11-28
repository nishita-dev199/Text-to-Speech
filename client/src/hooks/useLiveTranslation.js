import { useCallback, useEffect, useRef, useState } from 'react'
import { recordingsService } from '../services/recordings.js'

export function useLiveTranslation(sourceText, sourceLanguage = 'auto', targetLanguage = 'hi') {
  const [translated, setTranslated] = useState('')
  const [detectedSourceLanguage, setDetectedSourceLanguage] = useState('')
  const [status, setStatus] = useState('idle')
  const [errorMessage, setErrorMessage] = useState('')

  const requestIdRef = useRef(0)
  const abortRef = useRef(null)
  const hydratedSnapshotRef = useRef(null)

  const cancelInFlight = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [])

  useEffect(() => {
    const trimmed = sourceText.trim()
    const hydrated = hydratedSnapshotRef.current
    if (hydrated) {
      hydratedSnapshotRef.current = null
      if (hydrated.targetLanguage === targetLanguage && (!hydrated.sourceText || hydrated.sourceText === trimmed)) {
        return undefined
      }
    }
    if (!trimmed || !targetLanguage || targetLanguage === 'none') {
      cancelInFlight()
      setTranslated('')
      setDetectedSourceLanguage('')
      setErrorMessage('')
      setStatus('idle')
      return undefined
    }

    if (
      sourceLanguage !== 'auto' &&
      sourceLanguage.split('-')[0].toLowerCase() === String(targetLanguage).split('-')[0].toLowerCase()
    ) {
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
    hydratedSnapshotRef.current = null
    setTranslated('')
    setDetectedSourceLanguage('')
    setErrorMessage('')
    setStatus('idle')
  }, [cancelInFlight])

  const hydrate = useCallback(
    (nextTranslated, detectedLang = '', hydratedSourceText = sourceText, hydratedTarget = targetLanguage) => {
      requestIdRef.current += 1
      cancelInFlight()
      hydratedSnapshotRef.current = nextTranslated
        ? {
            sourceText: String(hydratedSourceText ?? '').trim(),
            targetLanguage: hydratedTarget,
          }
        : null
      setTranslated(nextTranslated || '')
      setDetectedSourceLanguage(detectedLang)
      setErrorMessage('')
      setStatus(nextTranslated ? 'ready' : 'idle')
    },
    [cancelInFlight, sourceText, targetLanguage],
  )

  return { translated, detectedSourceLanguage, status, errorMessage, reset, hydrate }
}
