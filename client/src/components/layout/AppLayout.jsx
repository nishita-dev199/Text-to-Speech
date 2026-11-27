import { useState } from 'react'
import { LuFileText, LuHistory, LuLightbulb, LuMenu, LuX } from 'react-icons/lu'
import { APP_NAME } from '../../utils/constants.js'

const nav = [
  { href: '#transcribe', label: 'Transcribe', icon: LuFileText },
  { href: '#history', label: 'History', icon: LuHistory },
  { href: '#tips', label: 'Tips', icon: LuLightbulb },
]

export default function AppLayout({ children, onOpenHistory }) {
  const [menuOpen, setMenuOpen] = useState(false)

  const handleNavClick = (item, event) => {
    setMenuOpen(false)
    if (item.href === '#history') {
      event.preventDefault()
      onOpenHistory?.()
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden lg:grid lg:grid-cols-[108px_1fr] lg:overflow-x-visible">
      <aside className="hidden border-r border-ink/8 bg-paper lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:items-center lg:gap-10 lg:py-7">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-paper">
          ST
        </span>
        <nav className="flex flex-col items-center gap-6 text-[11px] font-semibold uppercase tracking-[0.22em] text-ink/60">
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-ink"
              onClick={
                item.href === '#history'
                  ? (event) => {
                      event.preventDefault()
                      onOpenHistory?.()
                    }
                  : undefined
              }
            >
              {item.label}
            </a>
          ))}
        </nav>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="relative z-30 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-paper">
              ST
            </span>
            <p className="truncate font-display text-2xl tracking-[0.06em]">{APP_NAME}</p>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink/15 bg-paper text-ink shadow-sm"
          >
            {menuOpen ? <LuX className="h-5 w-5" /> : <LuMenu className="h-5 w-5" />}
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 top-[72px] z-20 bg-ink/25" onClick={() => setMenuOpen(false)} />
              <nav
                id="mobile-nav-menu"
                aria-label="Mobile navigation"
                className="absolute left-4 right-4 top-full z-30 mt-1 flex flex-col gap-1 rounded-[24px] border border-ink/12 bg-paper p-3 shadow-[0_20px_50px_rgba(17,17,17,0.16)]"
              >
                {nav.map((item) => {
                  const Icon = item.icon
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={(event) => handleNavClick(item, event)}
                      className="flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink/80 hover:bg-mist hover:text-ink"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </a>
                  )
                })}
              </nav>
            </>
          )}
        </header>

        <main className="min-w-0 flex-1 px-3 pb-8 sm:px-5 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  )
}
