import { useEffect } from 'react'
import { formatDuration } from '../domain/duration'
import { formatDateFiYear, formatTime } from '../domain/reassign'
import { evaluateDay } from '../domain/travel'
import { useAppState } from '../state'
import { STATUS_BADGE_CLASS, STATUS_LABEL } from './format'

interface Props {
  cleanerId: string
  onClose: () => void
}

/** Sivupaneeli: siivoojan tiedot ja valitun päivän käynnit. */
export function CleanerPanel({ cleanerId, onClose }: Props) {
  const { data, selectedDate } = useAppState()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const cleaner = data.cleaners.find((c) => c.id === cleanerId)
  if (!cleaner) return null
  const customerOf = (id: string) => data.customers.find((c) => c.id === id)
  const visits = data.visits
    .filter((v) => v.cleanerId === cleaner.id && v.date === selectedDate)
    .sort((a, b) => a.start - b.start)
  const work = evaluateDay(
    cleaner,
    visits.map((v) => ({ location: customerOf(v.customerId)!.location, start: v.start, end: v.end })),
  ).workMinutes
  const absent = data.absences.some((a) => a.cleanerId === cleaner.id && a.date === selectedDate)

  return (
    <div aria-label="Työntekijän tiedot" className="flex h-full flex-col">
      <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{cleaner.name}</h2>
          <p className="text-sm text-slate-500">Kotialue: {cleaner.homeArea}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sulje paneeli"
          className="rounded-md px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100"
        >
          ×
        </button>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
        <p>
          <span className="font-medium">Lemmikit:</span> {cleaner.petsOk ? 'sietää' : 'ei siedä'}
        </p>
        <p>
          <span className="font-medium">Työaika:</span> {formatTime(cleaner.workdayStart)}–
          {formatTime(cleaner.workdayEnd)}, enintään {formatDuration(cleaner.maxWorkMinutes)} päivässä
        </p>
        <p>
          <span className="font-medium">{formatDateFiYear(selectedDate)}:</span>{' '}
          {absent ? 'poissa' : `${formatDuration(work)} / ${formatDuration(cleaner.maxWorkMinutes)}`}
        </p>
        <section>
          <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">Päivän käynnit</h3>
          {visits.length === 0 ? (
            <p className="mt-1 text-slate-500">Ei käyntejä.</p>
          ) : (
            <ul className="mt-1 divide-y divide-slate-100">
              {visits.map((v) => (
                <li key={v.id} className="flex items-center justify-between py-1.5">
                  <span>
                    <span className="tabular-nums">
                      {formatTime(v.start)}–{formatTime(v.end)}
                    </span>{' '}
                    {customerOf(v.customerId)?.name}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[v.status]}`}>
                    {STATUS_LABEL[v.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
