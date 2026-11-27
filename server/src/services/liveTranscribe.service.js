import { WebSocket, WebSocketServer } from 'ws'
import env from '../config/env.js'
import { resolveBcp47 } from '../config/languages.js'
import { isRequestAuthorized } from '../middleware/index.js'
import logger from '../utils/logger.js'
import { getGeminiClient, isGeminiConfigured } from './geminiClient.js'

function sendJson(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload))
  }
}

export function attachLiveTranscribeWebSocket(httpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    handleProtocols: (protocols) => (protocols.has('stt-auth') ? 'stt-auth' : false),
  })

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url ?? '/', `http://${request.headers.host || 'localhost'}`)
    if (reqUrl.pathname !== '/ws/transcribe') {
      socket.destroy()
      return
    }

    if (!isRequestAuthorized(request)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, reqUrl)
    })
  })

  wss.on('connection', async (clientWs, reqUrl) => {
    if (!isGeminiConfigured()) {
      sendJson(clientWs, {
        type: 'error',
        code: 'SERVICE_NOT_CONFIGURED',
        message: 'Speech service is not configured on the server.',
      })
      clientWs.close(1008, 'Speech service unavailable')
      return
    }

    const language = reqUrl.searchParams.get('language') || 'auto'
    const modeParam = String(reqUrl.searchParams.get('mode') || 'VERBATIM').toUpperCase()
    const mode = modeParam === 'SMART' ? 'SMART' : 'VERBATIM'
    const bcp47 = resolveBcp47(language)

    let session = null
    let closed = false

    const cleanup = () => {
      if (closed) return
      closed = true
      if (session) {
        try {
          session.sendRealtimeInput({ audioStreamEnd: true })
        } catch {}
        try {
          session.close()
        } catch {}
        session = null
      }
    }

    try {
      const model = env.gemini.liveTranscribeModel
      const ai = getGeminiClient(/transcribe|live/i.test(model) ? { apiVersion: 'v1alpha' } : undefined)
      session = await ai.live.connect({
        model,
        config: {
          responseModalities: ['TEXT'],
          inputAudioTranscription: {
            languageCodes: bcp47 ? [bcp47] : [],
            mode,
          },
        },
        callbacks: {
          onopen: () => {
            sendJson(clientWs, {
              type: 'ready',
              language: bcp47 || 'auto',
              mode,
            })
          },
          onmessage: (message) => {
            const sc = message?.serverContent
            if (!sc) return

            if (sc.interimInputTranscription?.text) {
              sendJson(clientWs, {
                type: 'transcript',
                text: sc.interimInputTranscription.text,
                isFinal: false,
                languageCode: sc.interimInputTranscription.languageCode ?? null,
              })
            }

            if (sc.inputTranscription?.text) {
              sendJson(clientWs, {
                type: 'transcript',
                text: sc.inputTranscription.text,
                isFinal: sc.inputTranscription.finished !== false,
                languageCode: sc.inputTranscription.languageCode ?? null,
              })
            }

            const modelText = (sc.modelTurn?.parts ?? [])
              .map((part) => part.text ?? '')
              .join('')
              .trim()
            if (modelText && !sc.inputTranscription?.text && !sc.interimInputTranscription?.text) {
              sendJson(clientWs, {
                type: 'transcript',
                text: modelText,
                isFinal: Boolean(sc.turnComplete),
                languageCode: null,
              })
            }
          },
          onerror: (err) => {
            logger.warn('Gemini live session error:', err?.message ?? err)
            sendJson(clientWs, {
              type: 'error',
              code: 'LIVE_STREAM_ERROR',
              message: 'Live transcription stream failed.',
            })
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close(1000, 'Live session closed')
            }
          },
        },
      })
    } catch (error) {
      logger.error('Failed to open Gemini live session:', error?.message ?? error)
      sendJson(clientWs, {
        type: 'error',
        code: 'LIVE_CONNECT_FAILED',
        message: 'Could not start live transcription.',
      })
      clientWs.close(1011, 'Live connection failed')
      return
    }

    clientWs.on('message', (data, isBinary) => {
      if (!session || closed) return

      if (isBinary) {
        const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data)
        session.sendRealtimeInput({
          audio: {
            data: buffer.toString('base64'),
            mimeType: 'audio/pcm;rate=16000',
          },
        })
        return
      }

      try {
        const msg = JSON.parse(data.toString())
        if (msg?.type === 'audio' && msg.data) {
          session.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: msg.mimeType || 'audio/pcm;rate=16000',
            },
          })
        } else if (msg?.type === 'end') {
          session.sendRealtimeInput({ audioStreamEnd: true })
        }
      } catch {}
    })

    clientWs.on('close', cleanup)
    clientWs.on('error', cleanup)
  })

  return wss
}

