import { useMemo, useState } from 'react'
import { DEMO_DATES } from '../data/demoData'
import {
  customerMessageDraft,
  formatDateFi,
  formatTime,
  suggestAlternativeTimes,
  suggestForVisit,
} from '../domain/reassign'
import type { RescheduleOption, Visit } from '../domain/types'
import { useAppActions, useAppState } from '../state'
import { alertText, exceptionSummary, noCandidateMessage, openVisits, summaryText } from './exceptions'
import { keyAccessLabel } from './format'

interface Props {
  /** Jonossa olevat käynnit, joiden asiakasviesti on vielä merkitsemättä. */
  queue: string[]
  onQueue: (visitId: string) => void
  onDequeue: (visitId: string) => void
  onClose: () => void
}

export function HandlePanel({ queue, onQueue, onDequeue, onClose }: Props) {
  const { data, selectedDate } = useAppState()
  const { assign, proposeReschedule } = useAppActions()

  const open = useMemo(() => openVisits(data, selectedDate), [data, selectedDate])
  const summary = exceptionSummary(data, selectedDate)

  // Viestijono: vain käynnit, joille luonnos on tällä hetkellä mahdollinen.
  const draftable = queue.filter((id) => {
    const v = data.visits.find((x) => x.id === id)
    return v && ((v.status === 'suunniteltu' && v.cleanerId) || v.status === 'siirto_ehdotettu')
  })

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Käsittele poikkeukset</h2>
          <p className="text-sm text-slate-500">
            {summary.open > 0 ? alertText(summary) : summary.total > 0 ? summaryText(summary) : 'Ei käsiteltävää.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sulje käsittelypaneeli"
          className="rounded-md px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100"
        >
          ×
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {draftable.length > 0 && (
          <MessageEditor
            key={draftable[0]}
            visitId={draftable[0]}
            remaining={draftable.length - 1}
            onDone={() => onDequeue(draftable[0])}
          />
        )}

        {open.length === 0 && draftable.length === 0 && (
          <p className="text-sm text-slate-500">
            {summary.total > 0 ? 'Kaikki käynnit on käsitelty.' : 'Tälle päivälle ei ole käsittelemättömiä käyntejä.'}
          </p>
        )}

        {open.map((visit) => (
          <VisitCard
            key={visit.id}
            visit={visit}
            onAccept={(cleanerId) => {
              assign(visit.id, cleanerId)
              onQueue(visit.id)
            }}
            onPropose={(options) => {
              proposeReschedule(visit.id, options)
              onQueue(visit.id)
            }}
          />
        ))}
      </div>
    </div>
  )
}

function VisitCard({
  visit,
  onAccept,
  onPropose,
}: {
  visit: Visit
  onAccept: (cleanerId: string) => void
  onPropose: (options: RescheduleOption[]) => void
}) {
  const { data } = useAppState()
  const customer = data.customers.find((c) => c.id === visit.customerId)!
  const cleanerName = (id: string) => data.cleaners.find((c) => c.id === id)?.name ?? id

  // Ehdotukset lasketaan aina nykyisestä tilasta, joten aiemmat hyväksynnät huomioidaan.
  const { candidates, rejected } = useMemo(() => suggestForVisit(data, visit.id), [data, visit.id])
  const alternatives = useMemo(
    () => (candidates.length === 0 ? suggestAlternativeTimes(data, visit.id, DEMO_DATES) : []),
    [data, visit.id, candidates.length],
  )
  const top = candidates.slice(0, 3)
  const others = candidates.slice(3)

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-semibold text-slate-900">
            {customer.name} {customer.hasPets && <span title="Lemmikki">🐾</span>}
          </h3>
          <p className="text-sm text-slate-600">
            {customer.area} · klo {formatTime(visit.start)}–{formatTime(visit.end)}
          </p>
          <p className="text-xs text-slate-500">{keyAccessLabel(customer.keyAccess, cleanerName)}</p>
        </div>
      </div>

      {top.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {top.map((c, i) => (
            <li key={c.cleanerId} className="rounded-md border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs tabular-nums text-slate-400">{i + 1}.</span>
                  <span className="font-medium text-slate-900">{c.cleanerName}</span>
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-sky-900">
                    {Math.round(c.score)} p
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onAccept(c.cleanerId)}
                  className="rounded-md bg-emerald-600 px-3 py-1 text-sm font-medium text-white hover:bg-emerald-700"
                >
                  Hyväksy
                </button>
              </div>
              <ul className="mt-2 flex flex-wrap gap-1">
                {c.reasons.map((r) => (
                  <li key={r} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                    {r}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            {noCandidateMessage(rejected, customer.hasPets)}
          </p>
          {alternatives.length > 0 ? (
            <div>
              <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">Vaihtoehtoiset ajat</h4>
              <ul className="mt-1 space-y-2">
                {alternatives.map((o) => (
                  <li key={`${o.date}-${o.start}-${o.cleanerId}`} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-900">
                        {formatDateFi(o.date)} klo {formatTime(o.start)}–{formatTime(o.end)} · {o.cleanerName}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPropose([o])}
                        className="rounded-md bg-amber-500 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600"
                      >
                        Ehdota tätä
                      </button>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-1">
                      {o.reasons.map((r) => (
                        <li key={r} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                          {r}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              {alternatives.length > 1 && (
                <button
                  type="button"
                  onClick={() => onPropose(alternatives)}
                  className="mt-2 w-full rounded-md border border-amber-400 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100"
                >
                  Ehdota molempia vaihtoehtoja asiakkaalle
                </button>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-600">Vaihtoehtoisia aikoja ei löytynyt seuraavan kolmen arkipäivän ajalle.</p>
          )}
        </div>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-slate-600 hover:text-slate-900">Miksi muut eivät käy?</summary>
        <ul className="mt-2 space-y-1 text-slate-700">
          {others.map((c) => (
            <li key={c.cleanerId}>
              <span className="font-medium">{c.cleanerName}</span> – kelpaa, mutta ei kolmen parhaan joukossa (
              {Math.round(c.score)} p)
            </li>
          ))}
          {rejected.map((r) => (
            <li key={r.cleanerId}>
              <span className="font-medium">{r.cleanerName}</span> – {r.reason}
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

function MessageEditor({ visitId, remaining, onDone }: { visitId: string; remaining: number; onDone: () => void }) {
  const { data } = useAppState()
  const { markMessageSent } = useAppActions()
  const visit = data.visits.find((v) => v.id === visitId)!
  const customer = data.customers.find((c) => c.id === visit.customerId)!
  const [text, setText] = useState(() => {
    try {
      return customerMessageDraft(data, visitId)
    } catch (e) {
      console.error('Viestiluonnoksen luonti epäonnistui:', e)
      return ''
    }
  })

  return (
    <section className="rounded-lg border border-sky-300 bg-sky-50 p-4" aria-label="Asiakasviestin luonnos">
      <h3 className="font-semibold text-sky-950">Viestiluonnos: {customer.name}</h3>
      <p className="mt-1 text-xs text-sky-900">
        Demo: viestiä ei lähetetä oikeasti. ”Merkitse lähetetyksi” kirjaa vain lokiin, että viesti olisi lähetetty.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={12}
        className="mt-2 w-full rounded-md border border-sky-200 bg-white p-2 text-sm leading-relaxed text-slate-900"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-slate-600">{remaining > 0 ? `Jonossa vielä ${remaining} viestiä` : ''}</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onDone}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Ohita
          </button>
          <button
            type="button"
            onClick={() => {
              markMessageSent(visitId)
              onDone()
            }}
            className="rounded-md bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800"
          >
            Merkitse lähetetyksi
          </button>
        </div>
      </div>
    </section>
  )
}
