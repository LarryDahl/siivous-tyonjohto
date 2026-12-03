import { useEffect, useState } from 'react'
import { useAppActions, useAppState } from '../state'
import { AlertBar } from './AlertBar'
import { eventsForDate } from './exceptions'
import { HandlePanel } from './HandlePanel'
import { CleanerPanel } from './CleanerPanel'
import { LogPanel } from './LogPanel'
import { Timeline } from './Timeline'
import { TopBar } from './TopBar'
import { VisitPanel } from './VisitPanel'

type Panel = { kind: 'visit'; id: string } | { kind: 'cleaner'; id: string } | { kind: 'handle' } | { kind: 'log' } | null

export function App() {
  const { error, data, selectedDate } = useAppState()
  const { clearError } = useAppActions()
  const [panel, setPanel] = useState<Panel>(null)
  // Viestijono säilyy, vaikka paneeli vaihtuisi välillä.
  const [queue, setQueue] = useState<string[]>([])

  // Jos valittua käyntiä ei enää ole (esim. demodatan palautus), suljetaan paneeli.
  const visitGone = panel?.kind === 'visit' && !data.visits.some((v) => v.id === panel.id)
  useEffect(() => {
    if (visitGone) setPanel(null)
  }, [visitGone])

  // Demodatan palautus tyhjentää viestijonon (käyntejä ei enää ole samoina).
  useEffect(() => {
    setQueue((q) => q.filter((id) => data.visits.some((v) => v.id === id)))
  }, [data.visits])

  const selectedVisitId = panel?.kind === 'visit' ? panel.id : null
  const close = () => setPanel(null)

  return (
    <div className="min-h-screen min-w-[1280px] bg-slate-50 text-slate-900">
      <TopBar
        logOpen={panel?.kind === 'log'}
        logCount={eventsForDate(data.log, selectedDate).length}
        onReset={() => {
          setPanel(null)
          setQueue([])
        }}
        onToggleLog={() => setPanel((p) => (p?.kind === 'log' ? null : { kind: 'log' }))}
      />
      <div className="flex items-start">
        <main className="min-w-0 flex-1 px-6 py-5">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start justify-between rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900"
            >
              <span>{error}</span>
              <button type="button" onClick={clearError} className="ml-4 font-medium underline">
                Sulje
              </button>
            </div>
          )}
          <AlertBar onHandle={() => setPanel({ kind: 'handle' })} />
          <div className="overflow-x-auto">
            <Timeline
              selectedVisitId={selectedVisitId}
              onSelectVisit={(id) => setPanel(id ? { kind: 'visit', id } : null)}
              onShowCleaner={(id) => setPanel({ kind: 'cleaner', id })}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Harmaat ohuet palkit ovat siirtymiä. Punainen = vaatii toimenpiteitä, keltainen = siirto ehdotettu.
          </p>
        </main>

        {panel && (
          <aside className="sticky top-0 h-screen w-[26rem] shrink-0 self-start border-l border-slate-200 bg-white shadow-lg">
            {panel.kind === 'visit' && !visitGone && <VisitPanel visitId={panel.id} onClose={close} />}
            {panel.kind === 'cleaner' && <CleanerPanel cleanerId={panel.id} onClose={close} />}
            {panel.kind === 'handle' && (
              <HandlePanel
                queue={queue}
                onQueue={(id) => setQueue((q) => [...q, id])}
                onDequeue={(id) => setQueue((q) => q.filter((x) => x !== id))}
                onClose={close}
              />
            )}
            {panel.kind === 'log' && <LogPanel onClose={close} />}
          </aside>
        )}
      </div>
    </div>
  )
}
