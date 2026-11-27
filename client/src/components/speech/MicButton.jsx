import { LuMic } from 'react-icons/lu'

export default function MicButton({ isListening, onToggle, disabled }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={isListening}
      aria-label={isListening ? 'Stop listening' : 'Start listening'}
      className="relative grid h-[92px] w-[92px] place-items-center rounded-full border border-ink/10 bg-paper text-ink shadow-[0_16px_40px_rgba(17,17,17,0.18)] transition hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-50 sm:h-[108px] sm:w-[108px]"
    >
      {isListening && (
        <>
          <span className="pulse-ring absolute inset-0 rounded-full border-2 border-ink/40" />
          <span
            className="pulse-ring absolute inset-0 rounded-full border border-ink/20"
            style={{ animationDelay: '0.45s' }}
          />
        </>
      )}
      <LuMic className="relative h-9 w-9" aria-hidden="true" />
    </button>
  )
}
