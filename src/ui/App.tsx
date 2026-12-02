import { AINO_ID } from '../data/demoData'
import { useAppActions, useAppState } from '../state'

/** Väliaikainen tilanäkymä: JSON + kaksi painiketta tilan todentamiseen. */
export function App() {
  const state = useAppState()
  const { markAinoAbsent, resetDemo } = useAppActions()
  const ainoAbsent = state.data.absences.some(
    (a) => a.cleanerId === AINO_ID && a.date === state.selectedDate,
  )

  return (
    <main className="min-h-screen bg-slate-50 p-6 text-slate-900">
      <h1 className="text-2xl font-bold">Siivouksen työnjohto</h1>
      <p className="mt-1 text-slate-600">
        Valittu päivä: <strong>{state.selectedDate}</strong> (väliaikainen tilanäkymä)
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={markAinoAbsent}
          disabled={ainoAbsent}
          className="rounded bg-red-600 px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          Merkitse Aino poissaolevaksi
        </button>
        <button
          type="button"
          onClick={resetDemo}
          className="rounded border border-slate-400 bg-white px-4 py-2 font-medium"
        >
          Palauta demodata
        </button>
      </div>

      {state.error && (
        <p role="alert" className="mt-3 rounded bg-amber-100 p-2 text-amber-900">
          {state.error}
        </p>
      )}

      <p className="mt-4 text-sm text-slate-600">
        Poissaoloja: {state.data.absences.length} · Avoimia käyntejä:{' '}
        {state.data.visits.filter((v) => v.status === 'vaatii_toimenpiteitä').length} · Lokitapahtumia:{' '}
        {state.data.log.length}
      </p>

      <pre
        data-testid="state-json"
        className="mt-2 max-h-[60vh] overflow-auto rounded bg-slate-900 p-3 text-xs text-slate-100"
      >
        {JSON.stringify(state, null, 2)}
      </pre>
    </main>
  )
}
