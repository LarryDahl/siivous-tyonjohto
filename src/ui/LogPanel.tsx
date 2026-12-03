import { formatDateFiYear } from '../domain/reassign'
import type { LogEventType } from '../domain/types'
import { useAppState } from '../state'
import { eventsForDate } from './exceptions'

const TYPE_LABEL: Record<LogEventType, string> = {
  huomio: 'Huomio',
  poissaolo_peruttu: 'Poissaolo peruttu',
  sairastuminen: 'Poissaolo',
  siirto_ehdotettu: 'Siirtoehdotus',
  siirto_hyvaksytty: 'Siirto hyväksytty',
  siirto_hylatty: 'Siirto hylätty',
  ei_korvaajaa: 'Ei korvaajaa',
  korvaaja_asetettu: 'Korvaaja asetettu',
  viesti_lahetetty: 'Viesti',
}

function timeOf(timestamp: string): string {
  const d = new Date(timestamp)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })
}

export function LogPanel({ onClose }: { onClose: () => void }) {
  const { data, selectedDate } = useAppState()
  const events = eventsForDate(data.log, selectedDate)

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Loki</h2>
          <p className="text-sm text-slate-500">{formatDateFiYear(selectedDate)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sulje loki"
          className="rounded-md px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100"
        >
          ×
        </button>
      </header>
      <div className="flex-1 overflow-y-auto px-5 py-4">
        {events.length === 0 ? (
          <p className="text-sm text-slate-500">Ei tapahtumia tälle päivälle.</p>
        ) : (
          <ol className="space-y-3">
            {events.map((e, i) => (
              <li key={i} className="border-l-2 border-slate-200 pl-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="tabular-nums">{timeOf(e.timestamp)}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                    {TYPE_LABEL[e.type]}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-slate-900">{e.description}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
