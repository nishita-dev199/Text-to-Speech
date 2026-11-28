import { LuFolderOpen, LuTrash2, LuX } from 'react-icons/lu'
import { recordingsService } from '../../services/recordings.js'
import { getLanguageLabel } from '../../utils/constants.js'
import { formatDate, formatDuration } from '../../utils/format.js'

export default function HistoryPanel({
  open,
  items,
  loading,
  realtimeStatus = 'off',
  onClose,
  onRestore,
  onRemove,
  onClear,
}) {
  if (!open) return null

  const syncLabel =
    realtimeStatus === 'live'
      ? 'Live sync'
      : realtimeStatus === 'connecting' || realtimeStatus === 'stale'
        ? 'Syncing…'
        : null

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/35" onClick={onClose}>
      <aside
        id="history"
        className="flex h-full w-full max-w-md flex-col border-l border-ink/12 bg-paper shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-ink/8 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink/45">Saved sessions</p>
              {syncLabel && (
                <span className="inline-flex items-center gap-1 rounded-full border border-ink/12 bg-mist px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/70">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      realtimeStatus === 'live' ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  />
                  {syncLabel}
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold">Saved recordings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1 text-sm font-semibold hover:bg-mist"
          >
            <LuX className="h-4 w-4" />
            <span>Close</span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <p className="rounded-[22px] border border-ink/10 bg-mist px-4 py-8 text-center text-sm text-ink/50">
              Loading saved recordings…
            </p>
          ) : items.length === 0 ? (
            <p className="rounded-[22px] border border-ink/10 bg-mist px-4 py-8 text-center text-sm text-ink/50">
              Saved recordings and uploaded audio transcripts will appear here.
            </p>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-[22px] border border-ink/12 bg-paper p-4 shadow-[0_10px_24px_rgba(17,17,17,0.07)]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/45">
                    <span className="truncate">
                      {getLanguageLabel(item.language)}
                      {item.targetLanguage ? ` → ${getLanguageLabel(item.targetLanguage)}` : ''}
                    </span>
                    <span className="shrink-0">{formatDate(item.createdAt)}</span>
                  </div>

                  {item.title && <p className="mt-1 break-words text-xs font-semibold text-ink/60">{item.title}</p>}
                  <p className="mt-1.5 line-clamp-3 break-words text-sm leading-6">
                    {item.source || 'No transcript text'}
                  </p>

                  {item.durationSeconds > 0 && (
                    <p className="mt-1 text-xs text-ink/45">Duration: {formatDuration(item.durationSeconds)}</p>
                  )}

                  {item.hasAudio && (
                    <audio controls preload="none" src={recordingsService.audioUrl(item.id)} className="mt-2 h-9 w-full" />
                  )}

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper"
                      onClick={() => onRestore(item)}
                    >
                      <LuFolderOpen className="h-3.5 w-3.5" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs font-semibold hover:bg-mist"
                      onClick={() => onRemove(item.id)}
                    >
                      <LuTrash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <footer className="border-t border-ink/8 p-4">
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink/60 hover:text-ink"
            >
              <LuTrash2 className="h-4 w-4" />
              <span>Clear all history</span>
            </button>
          </footer>
        )}
      </aside>
    </div>
  )
}
