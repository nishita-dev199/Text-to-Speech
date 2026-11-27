import { LuArrowLeftRight } from 'react-icons/lu'
import { SOURCE_LANGUAGES, TARGET_LANGUAGES } from '../../utils/constants.js'

export default function LanguageToggle({
  sourceLanguage,
  targetLanguage,
  onSourceChange,
  onTargetChange,
  onSwap,
  disabled,
}) {
  const canSwap = sourceLanguage !== 'auto' && targetLanguage !== 'none' && sourceLanguage !== targetLanguage

  return (
    <div className="flex w-full max-w-full flex-col items-stretch gap-2 rounded-3xl border border-ink/15 bg-paper p-2.5 shadow-[0_12px_28px_rgba(17,17,17,0.09)] sm:inline-flex sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:p-2">
      <label className="flex w-full min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/55 sm:w-auto sm:pl-2">
        <span className="shrink-0">Speak</span>
        <select
          aria-label="Source speech language"
          value={sourceLanguage}
          disabled={disabled}
          onChange={(event) => onSourceChange(event.target.value)}
          className="min-w-0 flex-1 truncate rounded-full bg-mist px-3 py-1.5 text-sm font-semibold text-ink outline-none focus:ring-2 focus:ring-ink/20 disabled:opacity-50 sm:flex-initial"
        >
          {SOURCE_LANGUAGES.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={onSwap}
        disabled={disabled || !canSwap}
        title="Swap source and target languages"
        aria-label="Swap languages"
        className="grid h-8 w-8 shrink-0 place-items-center self-center rounded-full border border-ink/15 text-ink/70 hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-35"
      >
        <LuArrowLeftRight className="h-3.5 w-3.5" />
      </button>

      <label className="flex w-full min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/55 sm:w-auto sm:pr-1">
        <span className="shrink-0">To</span>
        <select
          aria-label="Target translation language"
          value={targetLanguage}
          disabled={disabled}
          onChange={(event) => onTargetChange(event.target.value)}
          className="min-w-0 flex-1 truncate rounded-full bg-mist px-3 py-1.5 text-sm font-semibold text-ink outline-none focus:ring-2 focus:ring-ink/20 disabled:opacity-50 sm:flex-initial"
        >
          {TARGET_LANGUAGES.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
