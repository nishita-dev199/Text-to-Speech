import { useState } from 'react'
import { LuCheck, LuCopy } from 'react-icons/lu'
import { getLanguageLabel } from '../../utils/constants.js'
import { countWords, formatDuration } from '../../utils/format.js'

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }

  return (
    <button
      type="button"
      onClick={copy}
      disabled={!text}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-ink/65 hover:border-ink/35 hover:text-ink disabled:opacity-40"
    >
      {copied ? <LuCheck className="h-3.5 w-3.5" /> : <LuCopy className="h-3.5 w-3.5" />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

function Column({ title, hint, footer, children, tone = 'white' }) {
  return (
    <article
      className={`flex min-h-[280px] min-w-0 flex-col rounded-[26px] border p-5 shadow-[0_18px_42px_rgba(17,17,17,0.1)] sm:min-h-[340px] sm:p-6 ${
        tone === 'peach' ? 'border-peach/50 bg-mist' : 'border-ink/12 bg-paper'
      }`}
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ink/45">{hint}</p>
          <h3 className="mt-1 break-words text-xl font-semibold tracking-tight">{title}</h3>
        </div>
        {footer}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto break-words pr-1 text-[1.05rem] leading-8">
        {children}
      </div>
    </article>
  )
}

export default function TranscriptColumns({
  sourceLanguage,
  targetLanguage,
  detectedLanguage,
  sourceText,
  interimText,
  segments = [],
  translated,
  translateStatus,
  translateError,
}) {
  const live = sourceText.trim()
  const words = countWords(`${sourceText} ${interimText}`)
  const sourceLabel = getLanguageLabel(detectedLanguage || sourceLanguage)
  const targetEnabled = targetLanguage && targetLanguage !== 'none'
  const targetLabel = targetEnabled ? getLanguageLabel(targetLanguage) : 'Translation off'

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Column
        title="Transcript"
        hint={detectedLanguage ? `Detected: ${sourceLabel}` : `Speaking: ${sourceLabel}`}
        footer={<CopyButton text={live} />}
      >
        {live || interimText ? (
          <>
            <p className="whitespace-pre-wrap">
              <span>{sourceText}</span>
              {interimText && <span className="italic text-peach-deep"> {interimText}</span>}
              <span className="ml-0.5 inline-block h-5 w-[2px] translate-y-[3px] bg-peach align-middle" />
            </p>

            {segments.length > 0 && (
              <details className="mt-4 rounded-2xl border border-ink/10 bg-mist/60 p-3 text-sm">
                <summary className="cursor-pointer font-semibold text-ink/75">
                  Timestamped segments ({segments.length})
                </summary>
                <ul className="mt-2 space-y-1.5 text-xs leading-5 text-ink/75">
                  {segments.map((seg, idx) => (
                    <li key={seg.id || idx}>
                      <span className="font-semibold text-ink">
                        [{formatDuration((seg.start_ms ?? seg.startMs ?? 0) / 1000)}]
                        {seg.speaker ? ` ${seg.speaker}:` : ''}
                      </span>{' '}
                      {seg.text}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <p className="text-ink/40">Tap the mic and speak in any language, or upload an audio file above.</p>
        )}
        <p className="mt-auto pt-6 text-xs font-medium uppercase tracking-[0.16em] text-ink/40">{words} words</p>
      </Column>

      <Column
        title={targetEnabled ? `${targetLabel} conversion` : 'Translation'}
        hint={targetEnabled ? 'Multilingual translation' : 'Select a target language above'}
        tone="peach"
        footer={<CopyButton text={translated} />}
      >
        {!targetEnabled ? (
          <p className="text-ink/40">Translation is turned off. Choose a target language to translate live.</p>
        ) : translated ? (
          <p className="whitespace-pre-wrap">{translated}</p>
        ) : (
          <p className="text-ink/40">
            {live
              ? translateStatus === 'error'
                ? translateError || 'Translation paused. Your speech is still saved on the left.'
                : 'Translating…'
              : 'Translated text appears here as you speak or after uploading audio.'}
          </p>
        )}
        <p className="mt-auto pt-6 text-xs font-medium uppercase tracking-[0.16em] text-ink/40">
          {translateStatus === 'working'
            ? 'Updating…'
            : translateStatus === 'error'
              ? 'Error'
              : `${countWords(translated)} words`}
        </p>
      </Column>
    </div>
  )
}
