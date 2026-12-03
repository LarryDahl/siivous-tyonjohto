import { useMemo, useState } from 'react'
import { DEMO_DATES } from '../data/demoData'
import { formatDateFi } from '../domain/reassign'
import { evaluateDay } from '../domain/travel'
import { formatDuration } from '../domain/duration'
import type { Cleaner, Customer, Visit } from '../domain/types'
import { useAppActions, useAppState } from '../state'
import { ConfirmModal } from './ConfirmModal'
import { RowMenu } from './RowMenu'
import { assignLanes, DAY_END, DAY_START, pct, travelSegments } from './timelineLayout'
import { LANE_HEIGHT, VisitBar } from './VisitBar'

const HOURS = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START / 60 + i)
const LABEL_COL = 'w-60 shrink-0'
const GRID_BG =
  'bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px)] bg-[length:10%_100%]'

interface Props {
  selectedVisitId: string | null
  onSelectVisit: (id: string | null) => void
  onShowCleaner: (id: string) => void
}

export function Timeline({ selectedVisitId, onSelectVisit, onShowCleaner }: Props) {
  const { data, selectedDate } = useAppState()
  const { markAbsent, cancelAbsence } = useAppActions()
  const [confirming, setConfirming] = useState<{ cleaner: Cleaner; week: boolean } | null>(null)

  const customerById = useMemo(() => new Map(data.customers.map((c) => [c.id, c])), [data.customers])
  const dayVisits = useMemo(() => data.visits.filter((v) => v.date === selectedDate), [data.visits, selectedDate])
  const unassigned = dayVisits.filter((v) => v.cleanerId === null)
  const isAbsentOn = (id: string, date: string) => data.absences.some((a) => a.cleanerId === id && a.date === date)
  const isAbsent = (id: string) => isAbsentOn(id, selectedDate)

  return (
    <div className="min-w-[900px] rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Tuntiasteikko */}
      <div className="flex border-b border-slate-200 bg-slate-50/80">
        <div className={`${LABEL_COL} px-4 py-2 text-xs font-medium uppercase tracking-wide text-slate-500`}>
          {formatDateFi(selectedDate)}2026
        </div>
        <div className="relative h-8 flex-1">
          {HOURS.map((h) => (
            <span
              key={h}
              className="absolute top-2 -translate-x-1/2 text-xs tabular-nums text-slate-500"
              style={{ left: `${pct(h * 60)}%` }}
            >
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        <div className="w-12 shrink-0" />
      </div>

      <TrackRow
        label={
          <div>
            <div className="text-sm font-semibold text-slate-900">Ilman tekijää</div>
            <div className="text-xs text-slate-500">
              {unassigned.length === 0 ? 'Ei avoimia käyntejä' : `${unassigned.length} käyntiä`}
            </div>
          </div>
        }
        visits={unassigned}
        customerById={customerById}
        selectedVisitId={selectedVisitId}
        onSelectVisit={onSelectVisit}
        tone="unassigned"
      />

      {data.cleaners.map((cleaner) => {
        const visits = dayVisits.filter((v) => v.cleanerId === cleaner.id)
        const absent = isAbsent(cleaner.id)
        const work = evaluateDay(
          cleaner,
          visits.map((v) => ({ location: customerById.get(v.customerId)!.location, start: v.start, end: v.end })),
        ).workMinutes
        return (
          <TrackRow
            key={cleaner.id}
            label={
              <div>
                <div className="flex items-center gap-2">
                  <RowMenu
                    cleanerName={cleaner.name}
                    alreadyAbsent={absent}
                    onMarkAbsent={() => setConfirming({ cleaner, week: false })}
                    onMarkAbsentWeek={() => setConfirming({ cleaner, week: true })}
                    onCancelAbsence={() => cancelAbsence(cleaner.id, selectedDate)}
                    onShowInfo={() => onShowCleaner(cleaner.id)}
                  />
                  {absent && (
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-800">
                      Poissa
                    </span>
                  )}
                  {cleaner.petsOk && (
                    <span className="text-[11px] text-slate-400" title="Sietää lemmikit">
                      🐾
                    </span>
                  )}
                </div>
                <div className="text-xs tabular-nums text-slate-500">
                  {absent ? '–' : `${formatDuration(work)} / ${formatDuration(cleaner.maxWorkMinutes)}`}
                </div>
              </div>
            }
            visits={visits}
            customerById={customerById}
            selectedVisitId={selectedVisitId}
            onSelectVisit={onSelectVisit}
            cleaner={cleaner}
            tone={absent ? 'absent' : 'normal'}
          />
        )
      })}

      {confirming && (
        <ConfirmModal
          title={`Merkitäänkö ${confirming.cleaner.name} poissaolevaksi?`}
          confirmLabel="Merkitse poissaolevaksi"
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const dates = confirming.week ? DEMO_DATES.filter((d) => !isAbsentOn(confirming.cleaner.id, d)) : [selectedDate]
            for (const d of dates) markAbsent(confirming.cleaner.id, d)
            setConfirming(null)
          }}
        >
          {confirming.week ? (
            <p>
              {confirming.cleaner.name} merkitään poissaolevaksi koko viikoksi (ma–pe). Kaikki hänen viikon
              käyntinsä irrotetaan ja ne siirtyvät riville ”Ilman tekijää”. Hälytyspalkki näyttää yhden päivän kerrallaan.
            </p>
          ) : (
            <p>
              {confirming.cleaner.name} merkitään poissaolevaksi päivälle {formatDateFi(selectedDate)}2026.{' '}
              {countVisits(dayVisits, confirming.cleaner.id)} käyntiä irrotetaan ja ne siirtyvät riville ”Ilman tekijää”.
            </p>
          )}
        </ConfirmModal>
      )}
    </div>
  )
}

function countVisits(visits: Visit[], cleanerId: string): string {
  const n = visits.filter((v) => v.cleanerId === cleanerId && v.status !== 'valmis').length
  return String(n)
}

interface TrackRowProps {
  label: React.ReactNode
  visits: Visit[]
  customerById: Map<string, Customer>
  selectedVisitId: string | null
  onSelectVisit: (id: string | null) => void
  cleaner?: Cleaner
  menu?: React.ReactNode
  tone: 'normal' | 'absent' | 'unassigned'
}

function TrackRow({ label, visits, customerById, selectedVisitId, onSelectVisit, cleaner, menu, tone }: TrackRowProps) {
  const { lanes, laneCount } = useMemo(() => assignLanes(visits), [visits])
  const segments = useMemo(
    () => (cleaner ? travelSegments(cleaner, visits, customerById) : []),
    [cleaner, visits, customerById],
  )
  const height = laneCount * LANE_HEIGHT + 8
  const toneClass =
    tone === 'absent'
      ? 'bg-[repeating-linear-gradient(135deg,#f8fafc,#f8fafc_8px,#f1f5f9_8px,#f1f5f9_16px)]'
      : tone === 'unassigned'
        ? 'bg-red-50/40'
        : 'bg-white'

  return (
    <div className={`flex border-b border-slate-100 last:border-b-0 ${toneClass}`}>
      <div className={`${LABEL_COL} flex items-center px-4`} style={{ minHeight: height }}>
        {label}
      </div>
      <div className={`relative flex-1 ${GRID_BG}`} style={{ height }}>
        {segments.map((s, i) => (
          <div
            key={i}
            title={`Siirtymä ${s.minutes} min`}
            className={`absolute z-0 h-1.5 rounded-full ${s.kind === 'home' ? 'bg-slate-200' : 'bg-slate-300'}`}
            style={{
              left: `${pct(s.start)}%`,
              width: `${Math.max(pct(s.end) - pct(s.start), 0.3)}%`,
              top: height / 2 - 3,
            }}
          />
        ))}
        {visits.map((v) => (
          <VisitBar
            key={v.id}
            visit={v}
            customer={customerById.get(v.customerId)!}
            lane={lanes.get(v.id) ?? 0}
            selected={v.id === selectedVisitId}
            onSelect={() => onSelectVisit(v.id === selectedVisitId ? null : v.id)}
          />
        ))}
      </div>
      <div className="flex w-12 shrink-0 items-center justify-center">{menu}</div>
    </div>
  )
}
