import { useEffect } from 'react'
import { formatDateFi, formatTime } from '../domain/reassign'
import { useAppState } from '../state'
import { keyAccessLabel, STATUS_BADGE_CLASS, STATUS_LABEL } from './format'

interface Props {
  visitId: string
  onClose: () => void
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children}</dd>
    </div>
  )
}

/** Sivupaneeli: asiakkaan tiedot ja käyntihistoria. */
export function VisitPanel({ visitId, onClose }: Props) {
  const { data } = useAppState()
  const visit = data.visits.find((v) => v.id === visitId)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const customer = visit && data.customers.find((c) => c.id === visit.customerId)
  if (!visit || !customer) return null

  const cleanerName = (id: string) => data.cleaners.find((c) => c.id === id)?.name ?? id
  const key = customer.keyAccess
  const holderAbsent =
    typeof key === 'object' &&
    data.absences.some((a) => a.cleanerId === key.holderCleanerId && a.date === visit.date)
  const history = data.visitHistory
    .filter((h) => h.customerId === customer.id)
    .sort((a, b) => b.visitCount - a.visitCount)
  const weekVisits = data.visits
    .filter((v) => v.customerId === customer.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)

  return (
    <aside
      aria-label="Käynnin tiedot"
      className="fixed right-0 top-0 z-40 flex h-full w-96 flex-col border-l border-slate-200 bg-white shadow-xl"
    >
      <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{customer.name}</h2>
          <p className="text-sm text-slate-500">{customer.area}</p>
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

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <dl className="space-y-4">
          <Field label="Käynti">
            {formatDateFi(visit.date)} klo {formatTime(visit.start)}–{formatTime(visit.end)}
            <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[visit.status]}`}>
              {STATUS_LABEL[visit.status]}
            </span>
          </Field>
          <Field label="Siivooja">{visit.cleanerId ? cleanerName(visit.cleanerId) : 'Ei tekijää'}</Field>
          <Field label="Lemmikki">{customer.hasPets ? 'Kyllä – vain lemmikit sietävä siivooja' : 'Ei'}</Field>
          <Field label="Avain">
            {keyAccessLabel(key, cleanerName)}
            {holderAbsent && (
              <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-800">
                haltija poissa
              </span>
            )}
          </Field>
          <Field label="Lisäohje">{customer.extraInstructions || '–'}</Field>
        </dl>

        {visit.proposals && visit.proposals.length > 0 && (
          <section>
            <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">Ehdotetut ajat</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {visit.proposals.map((p, i) => (
                <li key={i}>
                  {formatDateFi(p.date)} klo {formatTime(p.start)}–{formatTime(p.end)} ({p.cleanerName})
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">Käyntihistoria</h3>
          {history.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">Ei aiempia käyntejä.</p>
          ) : (
            <ul className="mt-1 divide-y divide-slate-100 text-sm">
              {history.map((h) => (
                <li key={h.cleanerId} className="flex justify-between py-1">
                  <span>{cleanerName(h.cleanerId)}</span>
                  <span className="tabular-nums text-slate-600">{h.visitCount} käyntiä</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">Viikon 50 käynnit</h3>
          <ul className="mt-1 divide-y divide-slate-100 text-sm">
            {weekVisits.map((v) => (
              <li key={v.id} className={`flex justify-between py-1 ${v.id === visit.id ? 'font-semibold' : ''}`}>
                <span className="tabular-nums">
                  {formatDateFi(v.date)} {formatTime(v.start)}–{formatTime(v.end)}
                </span>
                <span className="text-slate-600">{v.cleanerId ? cleanerName(v.cleanerId) : 'Ei tekijää'}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  )
}
