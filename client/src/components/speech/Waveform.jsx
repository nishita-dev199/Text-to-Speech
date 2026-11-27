export default function Waveform({ levels, active }) {
  return (
    <div className="flex h-12 items-end justify-center gap-1" aria-hidden="true">
      {levels.map((level, index) => (
        <span
          key={index}
          className="w-1 rounded-full bg-ink/80 sm:w-1.5"
          style={{
            height: `${active ? level : 10}%`,
            opacity: active ? 1 : 0.25,
            transition: 'height 80ms linear',
          }}
        />
      ))}
    </div>
  )
}
