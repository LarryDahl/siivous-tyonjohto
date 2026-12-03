import { DEMO_DATES } from '../data/demoData'
import { formatDateFi } from '../domain/reassign'
import { useAppActions, useAppState } from '../state'

interface Props {
  logOpen: boolean
  logCount: number
  onToggleLog: () => void
  /** Kutsutaan demodatan palautuksen yhteydessä (sulkee paneelit). */
  onReset: () => void
}

export function TopBar({ logOpen, logCount, onToggleLog, onReset }: Props) {
  const { selectedDate } = useAppState()
  const { selectDate, resetDemo } = useAppActions()

  return (
    <header className="flex items-center gap-6 border-b border-slate-200 bg-white px-6 py-3">
      <h1 className="text-lg font-semibold text-slate-900">Työnjohto – demo</h1>
      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800">
        Demo – kuvitteellinen data
      </span>

      <nav aria-label="Päivä" className="ml-4 flex gap-1 rounded-lg bg-slate-100 p-1">
        {DEMO_DATES.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => selectDate(d)}
            aria-pressed={d === selectedDate}
            className={`rounded-md px-3 py-1.5 text-sm font-medium tabular-nums transition ${
              d === selectedDate ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {formatDateFi(d)}
          </button>
        ))}
      </nav>

      <button
        type="button"
        onClick={onToggleLog}
        aria-pressed={logOpen}
        className={`ml-auto rounded-md border px-3 py-1.5 text-sm font-medium ${
          logOpen ? 'border-sky-400 bg-sky-50 text-sky-900' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        Loki ({logCount})
      </button>
      <button
        type="button"
        onClick={() => {
          resetDemo('terve')
          onReset()
        }}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Palauta demodata
      </button>
      <button
        type="button"
        onClick={() => {
          resetDemo('sairas')
          onReset()
        }}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Palauta: Aino sairastunut
      </button>
    </header>
  )
}
