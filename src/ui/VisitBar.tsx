import { formatTime } from '../domain/reassign'
import type { Customer, Visit } from '../domain/types'
import { STATUS_BAR_CLASS, STATUS_LABEL } from './format'
import { pct } from './timelineLayout'

interface Props {
  visit: Visit
  customer: Customer
  /** Kaista (0-alkuinen), jos käyntejä on limittäin. */
  lane: number
  selected: boolean
  onSelect: () => void
}

export const LANE_HEIGHT = 60

export function VisitBar({ visit, customer, lane, selected, onSelect }: Props) {
  const left = pct(visit.start)
  const width = pct(visit.end) - left
  return (
    <button
      type="button"
      onClick={onSelect}
      title={`${customer.name}, ${customer.area} · ${formatTime(visit.start)}–${formatTime(visit.end)} · ${STATUS_LABEL[visit.status]}`}
      aria-pressed={selected}
      className={`absolute z-10 overflow-hidden rounded-md border px-2 py-1 text-left text-xs leading-tight shadow-sm transition ${STATUS_BAR_CLASS[visit.status]} ${selected ? 'ring-2 ring-sky-500 ring-offset-1' : ''}`}
      style={{
        left: `${left}%`,
        width: `calc(${width}% - 2px)`,
        top: 4 + lane * LANE_HEIGHT,
        height: LANE_HEIGHT - 8,
      }}
    >
      <span className="flex items-center gap-1 font-semibold">
        <span className="truncate">{customer.name}</span>
        {customer.hasPets && (
          <span role="img" aria-label="Lemmikki" title="Lemmikki">
            🐾
          </span>
        )}
      </span>
      <span className="block truncate opacity-80">{customer.area}</span>
      <span className="block truncate tabular-nums opacity-80">
        {formatTime(visit.start)}–{formatTime(visit.end)}
      </span>
    </button>
  )
}
