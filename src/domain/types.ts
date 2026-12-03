/** Tasokoordinaatti kuvitteellisessa kartassa, yksikkö km. */
export interface Point {
  x: number
  y: number
}

export const AREAS = [
  'Kallio',
  'Töölö',
  'Herttoniemi',
  'Leppävaara',
  'Tikkurila',
  'Lauttasaari',
  'Pasila',
  'Malmi',
] as const
export type Area = (typeof AREAS)[number]

/** Työpäivä 07:00–17:00 (minuutteina vuorokauden alusta). */
export const WORKDAY_START = 7 * 60
export const WORKDAY_END = 17 * 60
/** Käynnit + siirtymät yhteensä, ylityötä ei sallita. */
export const MAX_WORK_MINUTES = 480

export interface Cleaner {
  id: string
  name: string
  homeArea: Area
  /** Kotialueen koordinaatit; siirtymät alkavat ja päättyvät tänne. */
  home: Point
  workdayStart: number
  workdayEnd: number
  maxWorkMinutes: number
  petsOk: boolean
}

export type KeyAccess =
  | 'koodilukko'
  | 'asiakas_kotona'
  | 'toimisto'
  | { holderCleanerId: string }

export interface Customer {
  id: string
  name: string
  area: Area
  location: Point
  hasPets: boolean
  keyAccess: KeyAccess
  /** Lyhyt lisäohje siivoojalle. */
  extraInstructions: string
}

export type VisitStatus =
  | 'suunniteltu'
  | 'vaatii_toimenpiteitä'
  | 'siirto_ehdotettu'
  | 'valmis'

/** Asiakkaalle ehdotettu uusi aika ja siivooja. */
export interface RescheduleOption {
  /** YYYY-MM-DD */
  date: string
  start: number
  end: number
  cleanerId: string
  cleanerName: string
  /** Ehdokaspisteet (0–100) kyseiselle siivoojalle ja ajalle. */
  score: number
  reasons: string[]
}

export interface Visit {
  id: string
  customerId: string
  cleanerId: string | null
  /** YYYY-MM-DD */
  date: string
  /** Minuutteina vuorokauden alusta. */
  start: number
  end: number
  status: VisitStatus
  /** Asiakkaalle ehdotetut vaihtoehtoiset ajat (status 'siirto_ehdotettu'). */
  proposals?: RescheduleOption[]
  /** Siivoojat, joilta käynti on irrotettu poissaolon vuoksi (poissaolon peruminen palauttaa käynnin sille, jonka poissaolo perutaan). */
  releasedFrom?: string[]
}

/** Tuttuus: montako kertaa siivooja on käynyt asiakkaan luona. */
export interface VisitHistory {
  cleanerId: string
  customerId: string
  visitCount: number
}

export interface Absence {
  cleanerId: string
  /** YYYY-MM-DD */
  date: string
}

export type LogEventType =
  | 'huomio'
  | 'sairastuminen'
  | 'poissaolo_peruttu'
  | 'siirto_ehdotettu'
  | 'siirto_hyvaksytty'
  | 'siirto_hylatty'
  | 'korvaaja_asetettu'
  | 'viesti_lahetetty'
  | 'ei_korvaajaa'

export interface LogEvent {
  /** ISO 8601 */
  timestamp: string
  type: LogEventType
  description: string
  /** Päivä (YYYY-MM-DD), jota tapahtuma koskee. */
  date?: string
  /** Käynti, jota tapahtuma koskee. */
  visitId?: string
}

/** Suunnittelun tila, jonka pohjalta korvaajaehdokkaat pisteytetään. */
export interface PlanningState {
  cleaners: Cleaner[]
  customers: Customer[]
  visits: Visit[]
  visitHistory: VisitHistory[]
  absences: Absence[]
}

/** Koko sovelluksen tila: suunnittelun tila + tapahtumaloki. */
export interface AppState extends PlanningState {
  log: LogEvent[]
}
