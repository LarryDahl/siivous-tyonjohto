import { useEffect, useState } from 'react'
import { useAppActions, useAppState } from '../state'
import { Timeline } from './Timeline'
import { TopBar } from './TopBar'
import { VisitPanel } from './VisitPanel'

export function App() {
  const { error, data } = useAppState()
  const { clearError } = useAppActions()
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null)

  // Jos valittua käyntiä ei enää ole (esim. demodatan palautus), suljetaan paneeli.
  const exists = selectedVisitId !== null && data.visits.some((v) => v.id === selectedVisitId)
  useEffect(() => {
    if (selectedVisitId !== null && !exists) setSelectedVisitId(null)
  }, [selectedVisitId, exists])

  return (
    <div className="min-h-screen min-w-[1280px] bg-slate-50 text-slate-900">
      <TopBar />
      <main className="px-6 py-5">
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
        <Timeline selectedVisitId={selectedVisitId} onSelectVisit={setSelectedVisitId} />
        <p className="mt-3 text-xs text-slate-500">
          Harmaat ohuet palkit ovat siirtymiä. Punainen = vaatii toimenpiteitä, keltainen = siirto ehdotettu.
        </p>
      </main>
      {selectedVisitId && exists && <VisitPanel visitId={selectedVisitId} onClose={() => setSelectedVisitId(null)} />}
    </div>
  )
}
