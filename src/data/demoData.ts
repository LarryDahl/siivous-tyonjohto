import { distanceKm, evaluateDay, travelMinutes } from '../domain/travel'
import {
  MAX_WORK_MINUTES,
  WORKDAY_END,
  WORKDAY_START,
  type Absence,
  type Area,
  type Cleaner,
  type Customer,
  type KeyAccess,
  type LogEvent,
  type Point,
  type Visit,
  type VisitHistory,
} from '../domain/types'

export const DEMO_SEED = 20261207
/** Viikko 50: ma 7.12. – pe 11.12.2026 */
export const DEMO_DATES = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'] as const
/** Demotilanteen päivä: tiistai 8.12.2026. */
export const DEMO_TUESDAY = '2026-12-08'
export const AINO_ID = 'cl-aino'
/** Tilanne, jossa Aino sairastuu tiistaina. Ei ole valmiiksi mukana `absences`-listassa. */
export const AINO_SICK_ABSENCE: Absence = { cleanerId: AINO_ID, date: DEMO_TUESDAY }
/**
 * Ainon tiistain käynnit ovat 90 min: neljä 2 h:n käyntiä (480 min) + siirtymät
 * ylittäisi 480 min enimmäistyöajan. Muilla käynneillä kesto on 120–240 min.
 */
export const AINO_TUESDAY_VISIT_MINUTES = 90

export interface DemoData {
  cleaners: Cleaner[]
  customers: Customer[]
  visits: Visit[]
  visitHistory: VisitHistory[]
  absences: Absence[]
  log: LogEvent[]
}

// ---------------------------------------------------------------------------
// Siemenellinen satunnaisuus
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------------------
// Staattiset lähtötiedot
// ---------------------------------------------------------------------------

const AREA_CENTERS: Record<Area, Point> = {
  Kallio: { x: 5, y: 6 },
  Töölö: { x: 3, y: 5 },
  Pasila: { x: 6, y: 9 },
  Lauttasaari: { x: -1, y: 3 },
  Herttoniemi: { x: 13, y: 5 },
  Malmi: { x: 13, y: 13 },
  Tikkurila: { x: 19, y: 19 },
  Leppävaara: { x: -9, y: 10 },
}

const AREA_CUSTOMER_COUNTS: Record<Area, number> = {
  Kallio: 6,
  Töölö: 5,
  Herttoniemi: 7,
  Leppävaara: 8,
  Tikkurila: 8,
  Lauttasaari: 5,
  Pasila: 6,
  Malmi: 5,
}

const CLEANER_DEFS: { key: string; name: string; area: Area; petsOk: boolean }[] = [
  { key: 'aino', name: 'Aino', area: 'Kallio', petsOk: true },
  { key: 'mikko', name: 'Mikko', area: 'Leppävaara', petsOk: false },
  { key: 'sari', name: 'Sari', area: 'Töölö', petsOk: true },
  { key: 'jukka', name: 'Jukka', area: 'Tikkurila', petsOk: false },
  { key: 'liisa', name: 'Liisa', area: 'Herttoniemi', petsOk: false },
  { key: 'petri', name: 'Petri', area: 'Pasila', petsOk: true },
  { key: 'hanna', name: 'Hanna', area: 'Lauttasaari', petsOk: false },
  { key: 'tuomas', name: 'Tuomas', area: 'Malmi', petsOk: false },
  { key: 'elina', name: 'Elina', area: 'Leppävaara', petsOk: true },
  { key: 'kalle', name: 'Kalle', area: 'Tikkurila', petsOk: false },
]

const FIRST_NAMES = [
  'Helena', 'Matti', 'Kaarina', 'Juhani', 'Anneli', 'Pekka', 'Marjatta', 'Olli', 'Tuula', 'Erkki',
  'Sirpa', 'Antti', 'Raili', 'Heikki', 'Leena', 'Timo', 'Pirkko', 'Jari', 'Aila', 'Ville',
  'Katriina', 'Risto', 'Eeva', 'Sakari', 'Outi',
]
const LAST_NAMES = [
  'Ahonen', 'Backman', 'Eskola', 'Forsman', 'Grönroos', 'Haapala', 'Itkonen', 'Jokela', 'Kauppi',
  'Lehtimäki', 'Mäkelin', 'Nurmi', 'Ollila', 'Paasio', 'Rantanen', 'Saarinen', 'Tammela', 'Uusitalo',
  'Vainio', 'Wikström', 'Ylönen', 'Åberg', 'Heinonen', 'Korpela', 'Laitinen', 'Mattila', 'Niskanen',
  'Peltola', 'Salmela',
]

const GENERAL_NOTES = [
  'Soita ovikelloa kahdesti.',
  'Käytä asiakkaan omia siivousaineita.',
  'Älä käytä klooripitoisia aineita.',
  'Vie roskat mennessäsi.',
  'Kengät pois eteisessä.',
  'Parveke vain pyydettäessä.',
  'Pyyhi keittiön tasot erityisen huolellisesti.',
  'Vaihda pyyhkeet kylpyhuoneessa.',
  'Pysäköinti pihassa vieraspaikalle.',
  'Ikkunat vain kuun ensimmäisellä käynnillä.',
]
const PET_NOTES = [
  'Koira on ystävällinen mutta haukkuu aluksi.',
  'Kissa pysyy makuuhuoneessa käynnin ajan.',
  'Kaksi kissaa, imuroi karvat sohvilta.',
  'Pieni koira, älä päästä ulos eteisestä.',
  'Kani häkissä olohuoneessa, älä häiritse.',
]

// ---------------------------------------------------------------------------
// Apufunktiot
// ---------------------------------------------------------------------------

/** Järjestää pysäkit lähimmän naapurin periaatteella lähtöpisteestä. */
function routeOrder(home: Point, list: Customer[]): Customer[] {
  const left = [...list]
  const out: Customer[] = []
  let cur = home
  while (left.length > 0) {
    let bestIdx = 0
    for (let i = 1; i < left.length; i++) {
      if (distanceKm(cur, left[i].location) < distanceKm(cur, left[bestIdx].location)) bestIdx = i
    }
    const [next] = left.splice(bestIdx, 1)
    out.push(next)
    cur = next.location
  }
  return out
}

interface PlannedVisit {
  customer: Customer
  start: number
  end: number
}

/** Asettaa käynnit peräkkäin; palauttaa null, jos päivä rikkoo rajoja. */
function layout(
  cleaner: Cleaner,
  ordered: Customer[],
  durations: number[],
  gaps: number[],
): PlannedVisit[] | null {
  let t = cleaner.workdayStart
  let prev = cleaner.home
  const plan: PlannedVisit[] = []
  ordered.forEach((customer, i) => {
    const arrive = t + travelMinutes(prev, customer.location) + gaps[i]
    const start = Math.ceil(arrive / 15) * 15
    const end = start + durations[i]
    plan.push({ customer, start, end })
    t = end
    prev = customer.location
  })
  const ev = evaluateDay(
    cleaner,
    plan.map((p) => ({ location: p.customer.location, start: p.start, end: p.end })),
  )
  return ev.violations.length === 0 ? plan : null
}

// ---------------------------------------------------------------------------
// Generaattori
// ---------------------------------------------------------------------------

export function generateDemoData(seed: number = DEMO_SEED): DemoData {
  const rng = mulberry32(seed)
  const int = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1))
  const choose = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]
  const round1 = (n: number) => Math.round(n * 10) / 10
  const jitter = (p: Point, r: number): Point => ({
    x: round1(p.x + (rng() * 2 - 1) * r),
    y: round1(p.y + (rng() * 2 - 1) * r),
  })

  const cleaners: Cleaner[] = CLEANER_DEFS.map((d) => ({
    id: `cl-${d.key}`,
    name: d.name,
    homeArea: d.area,
    home: jitter(AREA_CENTERS[d.area], 1),
    workdayStart: WORKDAY_START,
    workdayEnd: WORKDAY_END,
    maxWorkMinutes: MAX_WORK_MINUTES,
    petsOk: d.petsOk,
  }))
  const cleanerById = new Map(cleaners.map((c) => [c.id, c]))
  const aino = cleanerById.get(AINO_ID)!

  const customers: Customer[] = []
  let n = 0
  for (const area of Object.keys(AREA_CUSTOMER_COUNTS) as Area[]) {
    for (let k = 0; k < AREA_CUSTOMER_COUNTS[area]; k++) {
      const hasPets = rng() < 0.16
      customers.push({
        id: `cu-${String(n + 1).padStart(2, '0')}`,
        name: `${FIRST_NAMES[n % FIRST_NAMES.length]} ${LAST_NAMES[(n * 7) % LAST_NAMES.length]}`,
        area,
        location: jitter(AREA_CENTERS[area], 1.5),
        hasPets,
        keyAccess: 'koodilukko',
        extraInstructions: choose(hasPets ? PET_NOTES : GENERAL_NOTES),
      })
      n++
    }
  }

  // --- Ainon tiistai: neljä lähintä asiakasta, kolmas lemmikillinen -------
  const ainoCustomers = routeOrder(
    aino.home,
    [...customers]
      .sort((a, b) => distanceKm(aino.home, a.location) - distanceKm(aino.home, b.location))
      .slice(0, 4),
  )
  ainoCustomers.forEach((c, i) => {
    c.hasPets = i === 2
    c.extraInstructions = i === 2 ? 'Kaksi kissaa, imuroi karvat sohvilta.' : choose(GENERAL_NOTES)
  })
  const AINO_STARTS = [8 * 60, 10 * 60 + 15, 12 * 60 + 30, 15 * 60]

  // --- Käyntien rakentaminen ------------------------------------------------
  const visits: Visit[] = []
  const usedByDate = new Map<string, Set<string>>(DEMO_DATES.map((d) => [d, new Set<string>()]))
  const weekCount = new Map<string, number>()

  const place = (date: string, cleaner: Cleaner, p: PlannedVisit) => {
    visits.push({
      id: '',
      customerId: p.customer.id,
      cleanerId: cleaner.id,
      date,
      start: p.start,
      end: p.end,
      status: date === DEMO_DATES[0] ? 'valmis' : 'suunniteltu',
    })
    usedByDate.get(date)!.add(p.customer.id)
    weekCount.set(p.customer.id, (weekCount.get(p.customer.id) ?? 0) + 1)
  }

  const placeFixed = (date: string, cleaner: Cleaner, list: Customer[], starts: number[], dur: number[]) => {
    const plan = list.map((customer, i) => ({ customer, start: starts[i], end: starts[i] + dur[i] }))
    const ev = evaluateDay(
      cleaner,
      plan.map((p) => ({ location: p.customer.location, start: p.start, end: p.end })),
    )
    if (ev.violations.length > 0) {
      throw new Error(`Kiinteä päivä ei kelpaa (${cleaner.name}, ${date}): ${ev.violations.join(', ')}`)
    }
    plan.forEach((p) => place(date, cleaner, p))
  }

  const placeGeneric = (
    date: string,
    cleaner: Cleaner,
    style: { count: number; durations: number[]; gaps: number[] },
  ) => {
    const dayUsed = usedByDate.get(date)!
    const cands = customers
      .filter((c) => !dayUsed.has(c.id) && (!c.hasPets || cleaner.petsOk))
      .map((c) => ({
        c,
        score: distanceKm(cleaner.home, c.location) + rng() * 4 + 5 * (weekCount.get(c.id) ?? 0),
      }))
      .sort((a, b) => a.score - b.score)
    for (let count = style.count; count >= 2; count--) {
      const ordered = routeOrder(cleaner.home, cands.slice(0, count).map((x) => x.c))
      for (let attempt = 0; attempt < 8; attempt++) {
        const relaxed = attempt >= 4
        const durations = ordered.map(() => (relaxed ? 120 : choose(style.durations)))
        const gaps = ordered.map(() => (relaxed ? 0 : choose(style.gaps)))
        const plan = layout(cleaner, ordered, durations, gaps)
        if (plan) {
          plan.forEach((p) => place(date, cleaner, p))
          return
        }
      }
    }
    throw new Error(`Päivää ei saatu rakennettua: ${cleaner.name} ${date}`)
  }

  /** Kiinteä päivä: asiakkaat valitaan lähimmistä vapaista, ajat annettu. */
  const placeSlots = (date: string, cleaner: Cleaner, slots: { start: number; duration: number }[]) => {
    const dayUsed = usedByDate.get(date)!
    const taken: Customer[] = []
    for (let i = 0; i < slots.length; i++) {
      const best = customers
        .filter((c) => !dayUsed.has(c.id) && !taken.includes(c) && (!c.hasPets || cleaner.petsOk))
        .sort((a, b) => distanceKm(cleaner.home, a.location) - distanceKm(cleaner.home, b.location))[0]
      taken.push(best)
    }
    placeFixed(
      date,
      cleaner,
      routeOrder(cleaner.home, taken),
      slots.map((s) => s.start),
      slots.map((s) => s.duration),
    )
  }

  const FORCED_TUESDAY: Record<string, { start: number; duration: number }[]> = {
    // Muut lemmikkejä sietävät ovat kiinni klo 12.30–14.00 (Ainon lemmikkikäynti).
    'cl-sari': [{ start: 7 * 60 + 45, duration: 150 }, { start: 11 * 60 + 30, duration: 180 }],
    'cl-petri': [{ start: 7 * 60 + 45, duration: 150 }, { start: 12 * 60 + 15, duration: 180 }],
    'cl-elina': [{ start: 9 * 60, duration: 180 }, { start: 13 * 60, duration: 180 }],
    // Ei-lemmikkisiivoojat, joilla on tilaa Ainon muille käynneille:
    // Hanna on vapaa aamupäivän (8.00–9.30), Liisa keskipäivän (10.15–11.45).
    'cl-hanna': [{ start: 12 * 60 + 15, duration: 120 }, { start: 14 * 60 + 45, duration: 120 }],
    'cl-liisa': [{ start: 7 * 60 + 30, duration: 120 }, { start: 13 * 60, duration: 150 }],
  }

  for (const date of DEMO_DATES) {
    if (date === DEMO_TUESDAY) {
      placeFixed(
        date,
        aino,
        ainoCustomers,
        AINO_STARTS,
        ainoCustomers.map(() => AINO_TUESDAY_VISIT_MINUTES),
      )
      for (const [id, slots] of Object.entries(FORCED_TUESDAY)) placeSlots(date, cleanerById.get(id)!, slots)
      for (const cleaner of cleaners) {
        if (cleaner.id === AINO_ID || FORCED_TUESDAY[cleaner.id]) continue
        placeGeneric(date, cleaner, {
          count: 2,
          durations: [120, 150, 180],
          gaps: [0, 30, 60, 90, 120, 150],
        })
      }
    } else {
      for (const cleaner of cleaners) {
        placeGeneric(date, cleaner, {
          count: int(2, 3),
          durations: [120, 150, 180, 210, 240],
          gaps: [0, 0, 15, 30, 45],
        })
      }
    }
  }

  // Järjestys ja pysyvät tunnisteet.
  const cleanerOrder = new Map(cleaners.map((c, i) => [c.id, i]))
  visits.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      cleanerOrder.get(a.cleanerId!)! - cleanerOrder.get(b.cleanerId!)! ||
      a.start - b.start,
  )
  visits.forEach((v, i) => {
    v.id = `v-${String(i + 1).padStart(3, '0')}`
  })

  // --- Avaintiedot ------------------------------------------------------------
  const firstCleaner = new Map<string, string>()
  for (const v of visits) if (!firstCleaner.has(v.customerId)) firstCleaner.set(v.customerId, v.cleanerId!)
  for (const c of customers) {
    const r = rng()
    const holder = firstCleaner.get(c.id)
    let key: KeyAccess = 'koodilukko'
    if (r >= 0.4 && r < 0.65) key = 'asiakas_kotona'
    else if (r >= 0.65 && r < 0.8) key = 'toimisto'
    else if (r >= 0.8 && holder) key = { holderCleanerId: holder }
    c.keyAccess = key
  }
  ainoCustomers[0].keyAccess = 'asiakas_kotona'
  ainoCustomers[1].keyAccess = { holderCleanerId: AINO_ID }
  ainoCustomers[2].keyAccess = 'koodilukko'
  ainoCustomers[3].keyAccess = { holderCleanerId: AINO_ID }

  // --- Tuttuus ------------------------------------------------------------------
  const counts = new Map<string, VisitHistory>()
  const setCount = (cleanerId: string, customerId: string, visitCount: number) => {
    const key = `${cleanerId}|${customerId}`
    if (!counts.has(key)) counts.set(key, { cleanerId, customerId, visitCount })
  }
  for (const c of ainoCustomers) setCount(AINO_ID, c.id, int(10, 22))
  for (const v of visits) setCount(v.cleanerId!, v.customerId, int(2, 12))
  for (const c of customers) {
    for (let i = 0; i < 2; i++) {
      const other = choose(cleaners)
      if (c.hasPets && !other.petsOk) continue
      setCount(other.id, c.id, int(1, 3))
    }
  }
  const visitHistory = [...counts.values()].sort(
    (a, b) => a.cleanerId.localeCompare(b.cleanerId) || a.customerId.localeCompare(b.customerId),
  )

  const log: LogEvent[] = [
    { timestamp: '2026-12-04T14:30:00', type: 'huomio', description: 'Viikon 50 käyntisuunnitelma valmis.' },
    { timestamp: '2026-12-07T17:05:00', type: 'huomio', description: 'Maanantain käynnit merkitty valmiiksi.' },
  ]

  return { cleaners, customers, visits, visitHistory, absences: [], log }
}

/** Palauttaa joka kutsulla täysin uuden demotilan (ei jaettua oliota). */
export function createDemoState(): DemoData {
  return generateDemoData()
}
