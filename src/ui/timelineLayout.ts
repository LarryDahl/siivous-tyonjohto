import { travelMinutes } from '../domain/travel'
import type { Cleaner, Customer, Visit } from '../domain/types'

/** Aikajanan näkyvä aikaväli: 07:00–17:00. */
export const DAY_START = 7 * 60
export const DAY_END = 17 * 60
export const DAY_SPAN = DAY_END - DAY_START

/** Aika (min) → vaakasijainti prosentteina aikajanalla. */
export function pct(minutes: number): number {
  return ((Math.min(Math.max(minutes, DAY_START), DAY_END) - DAY_START) / DAY_SPAN) * 100
}

/**
 * Jakaa limittäiset käynnit riveille (kaistoille), jotta ne eivät peitä toisiaan.
 * Palauttaa kaistan jokaiselle käynnille ja kaistojen määrän.
 */
export function assignLanes(visits: Visit[]): { lanes: Map<string, number>; laneCount: number } {
  const sorted = [...visits].sort((a, b) => a.start - b.start || a.end - b.end)
  const laneEnds: number[] = []
  const lanes = new Map<string, number>()
  for (const v of sorted) {
    let lane = laneEnds.findIndex((end) => end <= v.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(v.end)
    } else {
      laneEnds[lane] = v.end
    }
    lanes.set(v.id, lane)
  }
  return { lanes, laneCount: Math.max(1, laneEnds.length) }
}

export interface TravelSegment {
  start: number
  end: number
  minutes: number
  /** 'between' = käyntien välissä, 'home' = kotoa tai kotiin. */
  kind: 'between' | 'home'
}

/** Siirtymäpalkit siivoojan päivälle (aikajärjestyksessä olevat käynnit). */
export function travelSegments(
  cleaner: Pick<Cleaner, 'home'>,
  visits: Visit[],
  customerById: Map<string, Customer>,
): TravelSegment[] {
  const sorted = [...visits].sort((a, b) => a.start - b.start)
  const out: TravelSegment[] = []
  let prevLoc = cleaner.home
  let prevEnd: number | null = null
  for (const v of sorted) {
    const loc = customerById.get(v.customerId)?.location
    if (!loc) continue
    const minutes = travelMinutes(prevLoc, loc)
    if (prevEnd === null) {
      out.push({ start: v.start - minutes, end: v.start, minutes, kind: 'home' })
    } else {
      out.push({ start: prevEnd, end: Math.min(prevEnd + minutes, v.start), minutes, kind: 'between' })
    }
    prevLoc = loc
    prevEnd = v.end
  }
  if (prevEnd !== null) {
    const minutes = travelMinutes(prevLoc, cleaner.home)
    out.push({ start: prevEnd, end: prevEnd + minutes, minutes, kind: 'home' })
  }
  return out
}
