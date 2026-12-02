import { useAppState } from '../state'
import { alertText, exceptionSummary, summaryText } from './exceptions'

interface Props {
  onHandle: () => void
}

/** Hälytyspalkki avoimille poikkeuskäynneille; kun kaikki on käsitelty, yhteenveto. */
export function AlertBar({ onHandle }: Props) {
  const { data, selectedDate } = useAppState()
  const s = exceptionSummary(data, selectedDate)

  if (s.open > 0) {
    return (
      <div
        role="alert"
        className="mb-4 flex items-center justify-between rounded-lg border border-red-300 bg-red-50 px-4 py-3"
      >
        <p className="text-sm font-semibold text-red-900">{alertText(s)}</p>
        <button
          type="button"
          onClick={onHandle}
          className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700"
        >
          Käsittele
        </button>
      </div>
    )
  }
  if (s.total > 0) {
    return (
      <div
        role="status"
        className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
      >
        {summaryText(s)}
      </div>
    )
  }
  return null
}
