import { describe, expect, it } from 'vitest'
import { AINO_ID, createDemoState, DEMO_TUESDAY } from '../data/demoData'
import {
  assignVisit,
  cancelAbsence,
  customerMessageDraft,
  markAbsent,
  markMessageSent,
  proposeReschedule,
  suggestAlternativeTimes,
  suggestForVisit,
} from '../domain/reassign'
import type { AppState } from '../domain/types'
import { appReducer, createInitialState } from './reducer'
import { clearState, loadState, saveState, SCHEMA_VERSION, STORAGE_KEY } from './storage'

const TS = '2026-12-08T06:30:00'

/** Jäädyttää olion syvästi: mutaatio heittää virheen (moduulit ovat strict-tilassa). */
function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o)
    for (const v of Object.values(o)) deepFreeze(v)
  }
  return o
}

const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T

/** Koko demopolku: poissaolo → paras korvaaja kaikille mahdollisille → siirtoehdotus loppuihin. */
function runDemoPath(start: AppState): AppState {
  let s = markAbsent(start, AINO_ID, DEMO_TUESDAY, TS)
  const ids = s.visits.filter((v) => v.cleanerId === null && v.date === DEMO_TUESDAY).map((v) => v.id)
  for (const id of ids) {
    const { candidates } = suggestForVisit(s, id)
    if (candidates.length > 0) {
      s = assignVisit(s, id, candidates[0].cleanerId, TS)
    } else {
      s = proposeReschedule(s, id, suggestAlternativeTimes(s, id), TS)
    }
    s = markMessageSent(s, id, TS)
    customerMessageDraft(s, id)
  }
  return s
}

describe('createDemoState', () => {
  it('palauttaa joka kutsulla uuden olioviittauksen, jonka sisältö on sama', () => {
    const a = createDemoState()
    const b = createDemoState()
    expect(a).not.toBe(b)
    expect(a.visits).not.toBe(b.visits)
    expect(a.visits[0]).not.toBe(b.visits[0])
    expect(a.log).not.toBe(b.log)
    expect(a).toEqual(b)
  })

  it('koko demopolku ei muuta myöhemmin palautettavaa dataa', () => {
    const before = clone(createDemoState())
    const start = createDemoState()
    const end = runDemoPath(start)
    expect(end.absences.length).toBe(1)
    expect(createDemoState()).toEqual(before)
    // myös lähtöolio itse säilyy koskemattomana
    expect(start).toEqual(before)
  })
})

describe('domain-funktiot eivät mutatoi syötettä', () => {
  it('koko demopolku onnistuu syvästi jäädytetyllä syötteellä ja jokainen vaihe säilyttää syötteensä', () => {
    const frozen = deepFreeze(createDemoState())
    const snapshot = clone(frozen)
    const end = runDemoPath(frozen)
    expect(frozen).toEqual(snapshot)
    expect(end).not.toBe(frozen)
    expect(end.visits.some((v) => v.status === 'siirto_ehdotettu')).toBe(true)
  })
})

describe('reset', () => {
  it('reducerin reset palauttaa sisällöltään createDemoState()-tilan ja demopäivän', () => {
    let s = createInitialState()
    s = appReducer(s, { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    s = appReducer(s, { type: 'selectDate', date: '2026-12-11' })
    s = appReducer(s, { type: 'reset' })
    expect(s.data).toEqual(createDemoState())
    expect(s.selectedDate).toBe(DEMO_TUESDAY)
    expect(s.error).toBeNull()
  })

  it('reset tallentuu: uudelleenlataus resetin jälkeen näyttää alkutilanteen', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    }
    let s = appReducer(createInitialState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    saveState(s, storage)
    expect(loadState(storage).data.absences).toHaveLength(1)
    s = appReducer(s, { type: 'reset' })
    saveState(s, storage)
    expect(store.has(STORAGE_KEY)).toBe(true)
    const reloaded = loadState(storage)
    expect(reloaded.data).toEqual(createDemoState())
    expect(reloaded.data.absences).toEqual([])
  })
})

describe('vanha tallennettu tila ja reset', () => {
  function memStorage(initial?: string) {
    const store = new Map<string, string>()
    if (initial !== undefined) store.set(STORAGE_KEY, initial)
    return {
      store,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    }
  }

  it('vanhan version tila (Aino valmiiksi poissa) hylätään ja käytetään demotilaa', () => {
    const old = { ...createDemoState(), absences: [{ cleanerId: AINO_ID, date: DEMO_TUESDAY }] }
    const raw = JSON.stringify({ version: 1, state: { data: old, selectedDate: DEMO_TUESDAY } })
    const s = loadState(memStorage(raw))
    expect(s.data.absences).toEqual([])
    expect(s.data).toEqual(createDemoState())
  })

  it('väärä schemaVersion ja puuttuva schemaVersion palauttavat demotilan', () => {
    const state = { data: createDemoState(), selectedDate: DEMO_TUESDAY }
    for (const wrapper of [{ schemaVersion: SCHEMA_VERSION - 1, state }, { state }]) {
      expect(loadState(memStorage(JSON.stringify(wrapper)))).toEqual(createInitialState())
    }
  })

  it('nykyisen version tila ladataan', () => {
    const storage = memStorage()
    const s = appReducer(createInitialState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    saveState(s, storage)
    expect(JSON.parse(storage.store.get(STORAGE_KEY)!).schemaVersion).toBe(SCHEMA_VERSION)
    expect(loadState(storage).data.absences).toHaveLength(1)
  })

  it('reset poistaa vanhan avaimen ja tallentaa uuden version', () => {
    const storage = memStorage(JSON.stringify({ version: 1, state: { foo: 'vanha' } }))
    expect(clearState(storage)).toBe(true)
    expect(storage.store.has(STORAGE_KEY)).toBe(false)
    saveState(appReducer(createInitialState(), { type: 'reset' }), storage)
    const saved = JSON.parse(storage.store.get(STORAGE_KEY)!)
    expect(saved.schemaVersion).toBe(SCHEMA_VERSION)
    expect(saved.state.data.absences).toEqual([])
  })

  it('removeItem-heitto ei kaada resetiä, ja localStorage-virheet jättävät sovelluksen muistitilaan', () => {
    const throwing = {
      getItem: () => { throw new Error('SecurityError') },
      setItem: () => { throw new Error('SecurityError') },
      removeItem: () => { throw new Error('SecurityError') },
    }
    expect(clearState(throwing)).toBe(false)
    expect(saveState(createInitialState(), throwing)).toBe(false)
    expect(loadState(throwing)).toEqual(createInitialState())
  })

  it('koko demopolku toimii resetin jälkeen', () => {
    let s = appReducer(createInitialState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    s = appReducer(s, { type: 'reset' })
    const end = runDemoPath(s.data)
    expect(end.absences).toHaveLength(1)
    expect(end.visits.filter((v) => v.status === 'vaatii_toimenpiteitä')).toHaveLength(0)
    // Ja merkintä onnistuu reducerin kautta ilman virhettä.
    const again = appReducer(s, { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    expect(again.error).toBeNull()
    expect(again.data.absences).toHaveLength(1)
  })
})

describe('poissaolon peruminen ja vaihtoehtoinen alkutilanne', () => {
  it('cancelAbsence palauttaa käsittelemättömät käynnit Ainolle', () => {
    const start = createDemoState()
    const absent = markAbsent(start, AINO_ID, DEMO_TUESDAY, TS)
    const back = cancelAbsence(absent, AINO_ID, DEMO_TUESDAY, TS)
    expect(back.absences).toEqual([])
    expect(back.visits).toEqual(start.visits)
    expect(back.log[back.log.length - 1].type).toBe('poissaolo_peruttu')
  })

  it('jo käsitelty käynti säilyy korvaajalla, loput palautuvat', () => {
    const absent = markAbsent(createDemoState(), AINO_ID, DEMO_TUESDAY, TS)
    const id = absent.visits.find((v) => v.cleanerId === null && v.date === DEMO_TUESDAY)!.id
    const best = suggestForVisit(absent, id).candidates[0]
    const assigned = assignVisit(absent, id, best.cleanerId, TS)
    const back = cancelAbsence(assigned, AINO_ID, DEMO_TUESDAY, TS)
    expect(back.visits.find((v) => v.id === id)!.cleanerId).toBe(best.cleanerId)
    expect(back.visits.filter((v) => v.cleanerId === AINO_ID && v.date === DEMO_TUESDAY)).toHaveLength(3)
  })

  it('cancelAbsence heittää, jos poissaoloa ei ole; reducer kirjaa virheen', () => {
    expect(() => cancelAbsence(createDemoState(), AINO_ID, DEMO_TUESDAY, TS)).toThrow()
    const s = appReducer(createInitialState(), { type: 'cancelAbsence', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    expect(s.error).not.toBeNull()
  })

  it('reset "sairas" asettaa Ainon poissaolevaksi ja 4 käyntiä vaatii toimenpiteitä', () => {
    const s = appReducer(createInitialState(), { type: 'reset', scenario: 'sairas', timestamp: TS })
    expect(s.data.absences).toEqual([{ cleanerId: AINO_ID, date: DEMO_TUESDAY }])
    expect(s.data.visits.filter((v) => v.status === 'vaatii_toimenpiteitä' && v.date === DEMO_TUESDAY)).toHaveLength(4)
    expect(s.selectedDate).toBe(DEMO_TUESDAY)
    // 'terve' (ja oletus) palauttaa terveen alkutilan
    expect(appReducer(s, { type: 'reset' }).data).toEqual(createDemoState())
    expect(appReducer(s, { type: 'reset', scenario: 'terve' }).data).toEqual(createDemoState())
  })
})

describe('tallennetun tilan viittausten eheys', () => {
  const wrap = (mutate: (d: ReturnType<typeof createDemoState>) => void) => {
    const data = clone(createDemoState())
    mutate(data)
    return JSON.stringify({ schemaVersion: SCHEMA_VERSION, state: { data, selectedDate: DEMO_TUESDAY } })
  }
  const storageOf = (raw: string) => ({ getItem: () => raw })

  it.each([
    ['käynnin asiakasta ei ole', (d: ReturnType<typeof createDemoState>) => void (d.visits[0].customerId = 'ei-ole')],
    ['käynnin siivoojaa ei ole', (d: ReturnType<typeof createDemoState>) => void (d.visits[0].cleanerId = 'ei-ole')],
    ['tuntematon käynnin status', (d: ReturnType<typeof createDemoState>) => void ((d.visits[0] as { status: string }).status = 'outo')],
    ['tuntematon alue', (d: ReturnType<typeof createDemoState>) => void ((d.customers[0] as { area: string }).area = 'Mars')],
    ['avaimen haltijaa ei ole', (d: ReturnType<typeof createDemoState>) => void (d.customers[0].keyAccess = { holderCleanerId: 'ei-ole' })],
    ['poissaolon siivoojaa ei ole', (d: ReturnType<typeof createDemoState>) => void d.absences.push({ cleanerId: 'ei-ole', date: DEMO_TUESDAY })],
    ['tuntematon lokityyppi', (d: ReturnType<typeof createDemoState>) => void ((d.log[0] as { type: string }).type = 'outo')],
  ])('%s → demotila', (_name, mutate) => {
    expect(loadState(storageOf(wrap(mutate)))).toEqual(createInitialState())
  })

  it('ehjä tila ladataan sellaisenaan', () => {
    const raw = wrap(() => {})
    expect(loadState(storageOf(raw)).data).toEqual(createDemoState())
  })
})
