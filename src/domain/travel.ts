import type { Cleaner, Point } from './types'

/** Kiertoreittikerroin linnuntien päälle. */
export const DETOUR_FACTOR = 1.4
/** Keskinopeus kaupunkiliikenteessä. */
export const SPEED_KMH = 20
/** Kiinteä lisä (pysäköinti, sisäänkäynti ym.). */
export const BASE_TRAVEL_MIN = 5

export function distanceKm(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/**
 * Siirtymäaika minuutteina: linnuntie × 1.4 / 20 km/h × 60 + 5 min,
 * pyöristettynä ylöspäin lähimpään 5 minuuttiin.
 */
export function travelMinutes(a: Point, b: Point): number {
  const raw = ((distanceKm(a, b) * DETOUR_FACTOR) / SPEED_KMH) * 60 + BASE_TRAVEL_MIN
  return Math.ceil(raw / 5 - 1e-9) * 5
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

export const VIOLATION_MAX_WORK = 'enimmäistyöaika ylittyy'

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
    // Sisäkkäisessä käynnissä aiempi, pidempi käynti määrää, milloin siivooja vapautuu.
    prevEnd = Math.max(prevEnd ?? s.end, s.end)
  }
  if (prevEnd !== null) {
    const back = travelMinutes(prevLoc, cleaner.home)
    travelMin += back
    if (prevEnd + back > cleaner.workdayEnd) violations.push('työpäivä päättyy liian myöhään')
  }
  const work = visitMin + travelMin
  if (work > cleaner.maxWorkMinutes) violations.push(VIOLATION_MAX_WORK)
  return { visitMinutes: visitMin, travelMinutes: travelMin, workMinutes: work, violations }
}
