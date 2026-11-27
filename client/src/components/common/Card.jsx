export default function Card({ title, description, children, className = '', actions }) {
  return (
    <section
      className={`rounded-[28px] border border-ink/12 bg-paper p-5 shadow-[0_18px_45px_rgba(17,17,17,0.09)] sm:p-6 ${className}`}
    >
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>}
            {description && <p className="mt-1 text-sm leading-6 text-ink/60">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}
