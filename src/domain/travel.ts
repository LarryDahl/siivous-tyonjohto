import type { Cleaner, Point } from './types'

/** Yksinkertainen siirtymämalli: kaupunkiliikenne ~30 km/h + 5 min kiinteä osuus. */
export const BASE_TRAVEL_MIN = 5
export const MINUTES_PER_KM = 2

export function distanceKm(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Siirtymäaika minuutteina kahden pisteen välillä (0, jos sama paikka). */
export function travelMinutes(a: Point, b: Point): number {
  const d = distanceKm(a, b)
  if (d < 0.05) return 0
  return Math.round(BASE_TRAVEL_MIN + MINUTES_PER_KM * d)
}

export interface Stop {
  location: Point
  start: number
  end: number
}

export interface DayEvaluation {
  visitMinutes: number
  travelMinutes: number
  /** Käynnit + siirtymät (koti → käynnit → koti). */
  workMinutes: number
  violations: string[]
}

type CleanerLimits = Pick<Cleaner, 'home' | 'workdayStart' | 'workdayEnd' | 'maxWorkMinutes'>

/**
 * Arvioi yhden siivoojan päivän: päällekkäisyydet, siirtymien mahtuminen,
 * työpäivän rajat ja enimmäistyöaika.
 */
export function evaluateDay(cleaner: CleanerLimits, stops: Stop[]): DayEvaluation {
  const sorted = [...stops].sort((a, b) => a.start - b.start)
  const violations: string[] = []
  let visitMin = 0
  let travelMin = 0
  let prevLoc = cleaner.home
  let prevEnd: number | null = null

  for (const s of sorted) {
    const t = travelMinutes(prevLoc, s.location)
    travelMin += t
    if (prevEnd === null) {
      if (s.start < cleaner.workdayStart + t) violations.push('ensimmäinen käynti alkaa liian aikaisin')
    } else if (s.start < prevEnd) {
      violations.push('käynnit menevät päällekkäin')
    } else if (s.start < prevEnd + t) {
      violations.push('siirtymä ei mahdu käyntien väliin')
    }
    visitMin += s.end - s.start
    prevLoc = s.location
    prevEnd = s.end
  }
  if (prevEnd !== null) {
    const back = travelMinutes(prevLoc, cleaner.home)
    travelMin += back
    if (prevEnd + back > cleaner.workdayEnd) violations.push('työpäivä päättyy liian myöhään')
  }
  const work = visitMin + travelMin
  if (work > cleaner.maxWorkMinutes) violations.push('enimmäistyöaika ylittyy')
  return { visitMinutes: visitMin, travelMinutes: travelMin, workMinutes: work, violations }
}
