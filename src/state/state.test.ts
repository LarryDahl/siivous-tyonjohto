import { describe, expect, it } from 'vitest'
import { AINO_ID, DEMO_TUESDAY, generateDemoData } from '../data/demoData'
import { suggestForVisit } from '../domain/reassign'
import { appReducer, createHealthyState, createInitialState } from './reducer'
import { loadState, saveState, SCHEMA_VERSION, STORAGE_KEY } from './storage'

const TS = '2026-12-08T06:30:00'

function fakeStorage(initial?: string) {
  const map = new Map<string, string>()
  if (initial !== undefined) map.set(STORAGE_KEY, initial)
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  }
}

describe('appReducer', () => {
  it('avautuu demopäivään tiistai 8.12.2026 tilanteessa, jossa Aino on sairastunut', () => {
    const s = createInitialState()
    expect(s.selectedDate).toBe('2026-12-08')
    expect(s.selectedDate).toBe(DEMO_TUESDAY)
    expect(s.data.absences).toEqual([{ cleanerId: AINO_ID, date: DEMO_TUESDAY }])
    expect(s.data.visits.filter((v) => v.status === 'vaatii_toimenpiteitä' && v.date === DEMO_TUESDAY)).toHaveLength(4)
    expect(s.error).toBeNull()
    // terve lähtötilanne on edelleen sama deterministinen demodata
    expect(createHealthyState().data).toEqual(generateDemoData())
  })

  it('markAbsent käyttää domain-funktiota', () => {
    const s = appReducer(createHealthyState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    expect(s.data.absences).toContainEqual({ cleanerId: AINO_ID, date: DEMO_TUESDAY })
    expect(s.data.visits.filter((v) => v.status === 'vaatii_toimenpiteitä')).toHaveLength(4)
    expect(s.data.log[s.data.log.length - 1].type).toBe('sairastuminen')
  })

  it('assign päivittää tilan ja seuraavat ehdotukset huomioivat sen', () => {
    let s = appReducer(createHealthyState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    const open = s.data.visits.filter((v) => v.status === 'vaatii_toimenpiteitä').sort((a, b) => a.start - b.start)
    const best = suggestForVisit(s.data, open[0].id).candidates[0]
    s = appReducer(s, { type: 'assign', visitId: open[0].id, cleanerId: best.cleanerId, timestamp: TS })
    expect(s.error).toBeNull()
    expect(s.data.visits.find((v) => v.id === open[0].id)?.cleanerId).toBe(best.cleanerId)
  })

  it('virheellinen assign jättää tilan ennalleen ja asettaa virheen; seuraava toiminto tyhjentää sen', () => {
    const s0 = appReducer(createHealthyState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    const pet = s0.data.visits.find(
      (v) => v.status === 'vaatii_toimenpiteitä' && s0.data.customers.find((c) => c.id === v.customerId)!.hasPets,
    )!
    const s1 = appReducer(s0, { type: 'assign', visitId: pet.id, cleanerId: 'cl-mikko', timestamp: TS })
    expect(s1.error).toMatch(/lemmikki/)
    expect(s1.data).toBe(s0.data)
    expect(appReducer(s1, { type: 'clearError' }).error).toBeNull()
    expect(appReducer(s1, { type: 'selectDate', date: '2026-12-09' }).error).toBeNull()
  })

  it('selectDate vaihtaa päivän', () => {
    expect(appReducer(createHealthyState(), { type: 'selectDate', date: '2026-12-09' }).selectedDate).toBe('2026-12-09')
  })

  it('reset palauttaa alkutilanteen (Aino sairastunut) ja demopäivän', () => {
    let s = appReducer(createHealthyState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    s = appReducer(s, { type: 'selectDate', date: '2026-12-11' })
    s = appReducer(s, { type: 'reset' })
    expect(s).toEqual(createInitialState())
    expect(s.data.absences).toEqual([{ cleanerId: AINO_ID, date: DEMO_TUESDAY }])
  })
})

describe('localStorage-tallennus', () => {
  it('tallentaa ja lataa saman tilan', () => {
    const storage = fakeStorage()
    let s = appReducer(createHealthyState(), { type: 'markAbsent', cleanerId: AINO_ID, date: DEMO_TUESDAY, timestamp: TS })
    s = appReducer(s, { type: 'selectDate', date: '2026-12-09' })
    expect(saveState(s, storage)).toBe(true)
    expect(loadState(storage)).toEqual(s)
  })

  it('virheilmoitusta ei tallenneta', () => {
    const storage = fakeStorage()
    saveState({ ...createHealthyState(), error: 'jokin virhe' }, storage)
    expect(loadState(storage).error).toBeNull()
  })

  it('puuttuva data → demodata', () => {
    expect(loadState(fakeStorage())).toEqual(createInitialState())
    expect(loadState(null)).toEqual(createInitialState())
  })

  it.each([
    ['rikkinäinen JSON', '{ei json'],
    ['väärä muoto', JSON.stringify({ schemaVersion: SCHEMA_VERSION, state: { foo: 1 } })],
    ['vanha muoto (version: 1, ei schemaVersionia)', JSON.stringify({ version: 1, state: { selectedDate: '2026-12-08', data: generateDemoData() } })],
    ['puuttuva schemaVersion', JSON.stringify({ state: createHealthyState() })],
    ['väärä versio', JSON.stringify({ schemaVersion: 99, state: createHealthyState() })],
    ['null', 'null'],
    ['taulukko', '[]'],
    [
      'rikkinäinen käynti',
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        state: { selectedDate: '2026-12-08', data: { ...generateDemoData(), visits: [{ id: 1 }] } },
      }),
    ],
  ])('%s → demodata', (_name, raw) => {
    expect(loadState(fakeStorage(raw))).toEqual(createInitialState())
  })

  it('getItem-heitto ei kaada latausta', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError')
      },
    }
    expect(loadState(throwing)).toEqual(createInitialState())
  })

  it('setItem-heitto ei kaada tallennusta', () => {
    const throwing = {
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(saveState(createHealthyState(), throwing)).toBe(false)
    expect(saveState(createHealthyState(), null)).toBe(false)
  })
})
