import { createInitialState, type StoreState } from './reducer'

export const STORAGE_KEY = 'siivous-tyonjohto:state'
const STORAGE_VERSION = 1

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

/** Palauttaa selaimen localStorage-olion tai null, jos se ei ole käytettävissä. */
function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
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
  return d.cleaners.length > 0 && cleanerOk && customerOk && visitOk && absenceOk
}

/** Lataa tallennetun tilan; puuttuessa tai rikkinäisenä palauttaa demodatan. */
export function loadState(storage: ReadableStorage | null = defaultStorage()): StoreState {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return createInitialState()
    const parsed: unknown = JSON.parse(raw)
    if (!isObject(parsed) || parsed.version !== STORAGE_VERSION || !isValidState(parsed.state)) {
      return createInitialState()
    }
    return { ...parsed.state, error: null }
  } catch {
    return createInitialState()
  }
}

/** Tallentaa tilan; epäonnistuminen (täysi levy, yksityinen tila) ei kaada sovellusta. */
export function saveState(state: StoreState, storage: WritableStorage | null = defaultStorage()): boolean {
  try {
    if (!storage) return false
    const persisted = { data: state.data, selectedDate: state.selectedDate }
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, state: persisted }))
    return true
  } catch {
    return false
  }
}
