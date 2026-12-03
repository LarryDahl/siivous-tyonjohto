import { formatDuration } from './duration'
import { evaluateDay, VIOLATION_MAX_WORK, type Stop } from './travel'
import type { Cleaner, Customer, PlanningState, Visit } from './types'

export interface ScoreBreakdown {
  /** 0–40 */
  travel: number
  /** 0–30 */
  familiarity: number
  /** 0–20 */
  key: number
  /** 0–10 */
  load: number
}

export interface Candidate {
  cleanerId: string
  cleanerName: string
  /** 0–100, yksi desimaali. */
  score: number
  breakdown: ScoreBreakdown
  /** Suomenkieliset lyhyet perustelut. */
  reasons: string[]
  addedTravelMinutes: number
  /** Päivän työaika (käynnit + siirtymät) käynnin lisäyksen jälkeen. */
  workMinutesAfter: number
}

export interface RejectedCandidate {
  cleanerId: string
  cleanerName: string
  reason: string
}

export interface CandidateResult {
  /** Paras ensin. */
  candidates: Candidate[]
  /** Hylätyt ja syy. */
  rejected: RejectedCandidate[]
}

export const MAX_TRAVEL_POINTS = 40
export const MAX_FAMILIARITY_POINTS = 30
export const MAX_KEY_POINTS = 20
export const MAX_LOAD_POINTS = 10
/** Lisäsiirtymä, jolla siirtymäpisteet ovat nollassa. */
export const TRAVEL_ZERO_AT_MIN = 60

/** Tuttuuspisteet: 0 käyntiä = 0, 1 = 15, 3 tai enemmän = 30; väliarvot lineaarisesti. */
export function familiarityPoints(visitCount: number): number {
  if (visitCount <= 0) return 0
  if (visitCount >= 3) return MAX_FAMILIARITY_POINTS
  return 15 + ((visitCount - 1) * 15) / 2
}

/** Siirtymäpisteet: 0 min lisäystä = 40 p, lineaarisesti nollaan 60 min kohdalla. */
export function travelPoints(addedMinutes: number): number {
  const added = Math.max(0, addedMinutes)
  return Math.max(0, MAX_TRAVEL_POINTS * (1 - added / TRAVEL_ZERO_AT_MIN))
}

const round1 = (n: number) => Math.round(n * 10) / 10

function stopsFor(visits: Visit[], customerById: Map<string, Customer>): Stop[] {
  return visits.map((v) => ({
    location: customerById.get(v.customerId)!.location,
    start: v.start,
    end: v.end,
  }))
}

function timesWord(n: number): string {
  return n === 1 ? '1 kerran' : `${n} kertaa`
}

/** Hakurakenteet, jotka voi rakentaa kerran ja käyttää monen rankReplacements-kutsun välillä. */
export interface PlanningIndex {
  customerById: Map<string, Customer>
  cleanerById: Map<string, Cleaner>
  /** `${siivoojaId}|${päivä}` → poissaolo */
  absent: Set<string>
  /** `${siivoojaId}|${päivä}` → päivän käynnit */
  visitsByCleanerDay: Map<string, Visit[]>
}

export function buildPlanningIndex(state: PlanningState): PlanningIndex {
  const visitsByCleanerDay = new Map<string, Visit[]>()
  for (const v of state.visits) {
    if (v.cleanerId === null) continue
    const key = `${v.cleanerId}|${v.date}`
    const list = visitsByCleanerDay.get(key)
    if (list) list.push(v)
    else visitsByCleanerDay.set(key, [v])
  }
  return {
    customerById: new Map(state.customers.map((c) => [c.id, c])),
    cleanerById: new Map(state.cleaners.map((c) => [c.id, c])),
    absent: new Set(state.absences.map((a) => `${a.cleanerId}|${a.date}`)),
    visitsByCleanerDay,
  }
}

/**
 * Palauttaa käynnille korvaajaehdokkaat pisteytettyinä (paras ensin) sekä
 * hylätyt ehdokkaat syineen. Puhdas funktio: ei muuta tilaa.
 *
 * Käynnin nykyinen siivooja ei ole ehdokas.
 */
export function rankReplacements(
  visit: Visit,
  state: PlanningState,
  index: PlanningIndex = buildPlanningIndex(state),
): CandidateResult {
  const { customerById, cleanerById } = index
  const customer = customerById.get(visit.customerId)
  if (!customer) throw new Error(`Tuntematon asiakas: ${visit.customerId}`)

  const isAbsent = (cleanerId: string) => index.absent.has(`${cleanerId}|${visit.date}`)

  const candidates: Candidate[] = []
  const rejected: RejectedCandidate[] = []

  for (const cleaner of state.cleaners) {
    if (cleaner.id === visit.cleanerId && !isAbsent(cleaner.id)) continue
    const reject = (reason: string) =>
      rejected.push({ cleanerId: cleaner.id, cleanerName: cleaner.name, reason })

    // 1. Poissaolo
    if (isAbsent(cleaner.id)) {
      reject('poissa kyseisenä päivänä')
      continue
    }
    // 4. Lemmikki
    if (customer.hasPets && !cleaner.petsOk) {
      reject('asiakkaalla on lemmikki, siivooja ei siedä lemmikkejä')
      continue
    }

    // 2. Mahtuminen päivään, 3. enimmäistyöaika
    const dayVisits = (index.visitsByCleanerDay.get(`${cleaner.id}|${visit.date}`) ?? []).filter(
      (v) => v.id !== visit.id,
    )
    const before = evaluateDay(cleaner, stopsFor(dayVisits, customerById))
    const after = evaluateDay(cleaner, [
      ...stopsFor(dayVisits, customerById),
      { location: customer.location, start: visit.start, end: visit.end },
    ])
    const fitProblems = after.violations.filter((v) => v !== VIOLATION_MAX_WORK)
    if (fitProblems.length > 0) {
      reject(`käynti ei mahdu päivään: ${[...new Set(fitProblems)].join(', ')}`)
      continue
    }
    if (after.workMinutes > cleaner.maxWorkMinutes) {
      reject(
        `päivän työaika ylittyisi: ${formatDuration(after.workMinutes)} / ${formatDuration(cleaner.maxWorkMinutes)}`,
      )
      continue
    }

    const { breakdown, reasons, addedTravelMinutes } = score(cleaner, after.workMinutes, after.travelMinutes - before.travelMinutes)
    candidates.push({
      cleanerId: cleaner.id,
      cleanerName: cleaner.name,
      score: round1(breakdown.travel + breakdown.familiarity + breakdown.key + breakdown.load),
      breakdown,
      reasons,
      addedTravelMinutes,
      workMinutesAfter: after.workMinutes,
    })
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.addedTravelMinutes - b.addedTravelMinutes ||
      a.cleanerId.localeCompare(b.cleanerId),
  )
  return { candidates, rejected }

  function score(cleaner: Cleaner, workAfter: number, addedRaw: number) {
    const reasons: string[] = []
    const added = Math.max(0, addedRaw)

    const travel = travelPoints(added)
    reasons.push(added === 0 ? 'ei lisäsiirtymää' : `+${added} min siirtymä`)

    const count =
      state.visitHistory.find((h) => h.cleanerId === cleaner.id && h.customerId === customer!.id)?.visitCount ?? 0
    const familiarity = familiarityPoints(count)
    reasons.push(count === 0 ? 'ei aiempia käyntejä asiakkaalla' : `käynyt asiakkaalla ${timesWord(count)}`)

    let key = 0
    const access = customer!.keyAccess
    if (access === 'koodilukko') {
      key = MAX_KEY_POINTS
      reasons.push('koodilukko')
    } else if (access === 'asiakas_kotona') {
      key = MAX_KEY_POINTS
      reasons.push('asiakas kotona')
    } else if (access === 'toimisto') {
      key = 10
      reasons.push('avain noudettava toimistolta')
    } else if (access.holderCleanerId === cleaner.id) {
      key = MAX_KEY_POINTS
      reasons.push('avain ehdokkaalla itsellään')
    } else if (isAbsent(access.holderCleanerId)) {
      key = 0
      reasons.push('avain sairastuneella siivoojalla – sovi nouto')
    } else {
      // Ei määritelty speksissä: avain toisella työvuorossa olevalla siivoojalla.
      key = 10
      const holder = cleanerById.get(access.holderCleanerId)
      reasons.push(`avain noudettava siivoojalta ${holder?.name ?? access.holderCleanerId}`)
    }

    const load = Math.max(0, MAX_LOAD_POINTS * (1 - workAfter / cleaner.maxWorkMinutes))
    reasons.push(`päivän työaika ${formatDuration(workAfter)} / ${formatDuration(cleaner.maxWorkMinutes)}`)

    return { breakdown: { travel, familiarity, key, load }, reasons, addedTravelMinutes: added }
  }
}
