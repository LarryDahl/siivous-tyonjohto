import { AREAS } from '../domain/types'
import { createInitialState, type StoreState } from './reducer'

export const STORAGE_KEY = 'siivous-tyonjohto:state'
/** Nosta aina, kun tallennetun tilan rakenne muuttuu: vanha tila hylätään. */
export const SCHEMA_VERSION = 2

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>
type RemovableStorage = Pick<Storage, 'removeItem'>

/** Palauttaa selaimen localStorage-olion tai null, jos se ei ole käytettävissä. */
function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch (e) {
    // Esim. Braven Shields tai Chromen evästeasetukset estävät localStorage-käytön.
    console.warn('localStorage ei ole käytettävissä, käytetään muistissa olevaa tilaa.', e)
    return null
  }
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/** Kevyt rakennetarkistus: riittää rikkinäisen tai vanhan datan tunnistamiseen. */
function isValidState(x: unknown): x is StoreState {
  if (!isObject(x) || typeof x.selectedDate !== 'string' || !isObject(x.data)) return false
  const d = x.data
  if (
    !Array.isArray(d.cleaners) ||
    !Array.isArray(d.customers) ||
    !Array.isArray(d.visits) ||
    !Array.isArray(d.visitHistory) ||
    !Array.isArray(d.absences) ||
    !Array.isArray(d.log)
  ) {
    return false
  }
  const cleanerOk = d.cleaners.every(
    (c) => isObject(c) && typeof c.id === 'string' && typeof c.name === 'string' && isObject(c.home),
  )
  const customerOk = d.customers.every(
    (c) => isObject(c) && typeof c.id === 'string' && isObject(c.location) && typeof c.hasPets === 'boolean',
  )
  const visitOk = d.visits.every(
    (v) =>
      isObject(v) &&
      typeof v.id === 'string' &&
      typeof v.customerId === 'string' &&
      (v.cleanerId === null || typeof v.cleanerId === 'string') &&
      typeof v.date === 'string' &&
      typeof v.start === 'number' &&
      typeof v.end === 'number' &&
      typeof v.status === 'string',
  )
  const absenceOk = d.absences.every(
    (a) => isObject(a) && typeof a.cleanerId === 'string' && typeof a.date === 'string',
  )
  const logOk = d.log.every((e) => isObject(e) && typeof e.timestamp === 'string' && typeof e.type === 'string')
  if (!(d.cleaners.length > 0 && cleanerOk && customerOk && visitOk && absenceOk && logOk)) return false
  return referencesOk(d as unknown as StoreState['data'])
}

const VISIT_STATUSES = ['suunniteltu', 'vaatii_toimenpiteitä', 'siirto_ehdotettu', 'valmis']
const LOG_TYPES = [
  'huomio',
  'sairastuminen',
  'poissaolo_peruttu',
  'siirto_ehdotettu',
  'siirto_hyvaksytty',
  'siirto_hylatty',
  'korvaaja_asetettu',
  'viesti_lahetetty',
  'ei_korvaajaa',
]

/** Viittausten eheys ja sallitut arvot: sovellus käyttää näitä ilman tarkistuksia. */
function referencesOk(d: StoreState['data']): boolean {
  const cleaners = new Set(d.cleaners.map((c) => c.id))
  const customers = new Set(d.customers.map((c) => c.id))
  const keyOk = (k: unknown) =>
    k === 'koodilukko' ||
    k === 'asiakas_kotona' ||
    k === 'toimisto' ||
    (isObject(k) && typeof k.holderCleanerId === 'string' && cleaners.has(k.holderCleanerId))
  return (
    d.customers.every((c) => (AREAS as readonly string[]).includes(c.area) && keyOk(c.keyAccess)) &&
    d.visits.every(
      (v) =>
        VISIT_STATUSES.includes(v.status) &&
        customers.has(v.customerId) &&
        (v.cleanerId === null || cleaners.has(v.cleanerId)),
    ) &&
    d.absences.every((a) => cleaners.has(a.cleanerId)) &&
    d.log.every((e) => LOG_TYPES.includes(e.type))
  )
}

/** Lataa tallennetun tilan; puuttuessa, vanhana tai rikkinäisenä palauttaa demodatan. */
export function loadState(storage: ReadableStorage | null = defaultStorage()): StoreState {
  let raw: string | null | undefined
  try {
    raw = storage?.getItem(STORAGE_KEY)
  } catch (e) {
    console.warn('Tallennetun tilan lukeminen epäonnistui, käytetään demodataa.', e)
    return createInitialState()
  }
  if (!raw) return createInitialState()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isObject(parsed) || parsed.schemaVersion !== SCHEMA_VERSION) {
      console.warn(
        `Tallennettu tila hylätty: schemaVersion ${isObject(parsed) ? String(parsed.schemaVersion) : '?'} ≠ ${SCHEMA_VERSION}. Käytetään demodataa.`,
      )
      return createInitialState()
    }
    if (!isValidState(parsed.state)) {
      console.warn('Tallennettu tila hylätty: rakenne ei kelpaa. Käytetään demodataa.')
      return createInitialState()
    }
    return { ...parsed.state, error: null }
  } catch (e) {
    console.warn('Tallennettu tila hylätty: JSON ei kelpaa. Käytetään demodataa.', e)
    return createInitialState()
  }
}

/** Tallentaa tilan; epäonnistuminen (täysi levy, yksityinen tila) ei kaada sovellusta. */
export function saveState(state: StoreState, storage: WritableStorage | null = defaultStorage()): boolean {
  try {
    if (!storage) return false
    const persisted = { data: state.data, selectedDate: state.selectedDate }
    storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, state: persisted }))
    return true
  } catch (e) {
    console.warn('Tilan tallennus epäonnistui, jatketaan muistissa olevalla tilalla.', e)
    return false
  }
}

/** Poistaa tallennetun tilan kokonaan (Palauta demodata). */
export function clearState(storage: RemovableStorage | null = defaultStorage()): boolean {
  try {
    if (!storage) return false
    storage.removeItem(STORAGE_KEY)
    return true
  } catch (e) {
    console.warn('Tallennetun tilan poisto epäonnistui.', e)
    return false
  }
}
