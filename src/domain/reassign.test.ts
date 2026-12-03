import { describe, expect, it } from 'vitest'
import { AINO_ID, DEMO_TUESDAY, generateDemoData } from '../data/demoData'
import {
  assignVisit,
  cancelAbsence,
  customerMessageDraft,
  markAbsent,
  proposeReschedule,
  suggestAlternativeTimes,
  suggestForVisit,
} from './reassign'
import { buildPlanningIndex, rankReplacements } from './scoring'
import { evaluateDay } from './travel'
import type { AppState, Cleaner, Customer, Point, Visit } from './types'

const TS = '2026-12-08T06:30:00'
const demo: AppState = generateDemoData()

function customerOf(s: AppState, v: Visit): Customer {
  return s.customers.find((c) => c.id === v.customerId)!
}

/** Tarkistaa kaikki ehdottomat rajoitteet koko tilasta. */
function expectNoConstraintViolations(s: AppState) {
  const dates = [...new Set(s.visits.map((v) => v.date))]
  for (const cleaner of s.cleaners) {
    for (const date of dates) {
      const mine = s.visits.filter((v) => v.cleanerId === cleaner.id && v.date === date)
      const absent = s.absences.some((a) => a.cleanerId === cleaner.id && a.date === date)
      if (absent) expect(mine, `${cleaner.name} ${date} poissa`).toEqual([])
      const ev = evaluateDay(
        cleaner,
        mine.map((v) => ({ location: customerOf(s, v).location, start: v.start, end: v.end })),
      )
      expect(ev.violations, `${cleaner.name} ${date}`).toEqual([])
      expect(ev.workMinutes).toBeLessThanOrEqual(480)
      for (const v of mine) if (customerOf(s, v).hasPets) expect(cleaner.petsOk).toBe(true)
    }
  }
}

describe('markAbsent', () => {
  const s = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
  const ainoTue = (st: AppState) => st.visits.filter((v) => v.cleanerId === AINO_ID && v.date === DEMO_TUESDAY)

  it('lisää poissaolon ja irrottaa Ainon tiistain käynnit', () => {
    expect(s.absences).toContainEqual({ cleanerId: AINO_ID, date: DEMO_TUESDAY })
    expect(ainoTue(s)).toEqual([])
    const released = s.visits.filter((v) => v.status === 'vaatii_toimenpiteitä')
    expect(released).toHaveLength(4)
    for (const v of released) {
      expect(v.cleanerId).toBeNull()
      expect(v.date).toBe(DEMO_TUESDAY)
    }
  })

  it('jättää muut käynnit ja muut päivät ennalleen', () => {
    const before = new Map(demo.visits.map((v) => [v.id, v]))
    for (const v of s.visits) {
      if (v.status === 'vaatii_toimenpiteitä') continue
      expect(v).toEqual(before.get(v.id))
    }
    expect(s.visits).toHaveLength(demo.visits.length)
  })

  it('lisää lokitapahtuman ja ei muuta alkuperäistä tilaa', () => {
    expect(s.log).toHaveLength(demo.log.length + 1)
    const last = s.log[s.log.length - 1]
    expect(last.type).toBe('sairastuminen')
    expect(last.timestamp).toBe(TS)
    expect(last.description).toContain('Aino')
    expect(last.description).toContain('4 käyntiä')
    expect(demo.absences).toEqual([])
    expect(demo.visits.every((v) => v.status !== 'vaatii_toimenpiteitä')).toBe(true)
  })

  it('on idempotentti poissaololistan osalta', () => {
    const twice = markAbsent(s, AINO_ID, DEMO_TUESDAY, TS)
    expect(twice.absences).toHaveLength(1)
  })

  it('heittää virheen tuntemattomalle siivoojalle', () => {
    expect(() => markAbsent(demo, 'cl-ei-ole', DEMO_TUESDAY)).toThrow(/Tuntematon siivooja/)
  })
})

describe('demotilanteen läpikäynti: Aino sairastuu tiistaina', () => {
  it('parhaat ehdotukset hyväksytään järjestyksessä, rajoitteet pitävät, lemmikkikäynnille saadaan kaksi aikaa', () => {
    let s = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
    const order = s.visits
      .filter((v) => v.status === 'vaatii_toimenpiteitä')
      .sort((a, b) => a.start - b.start)
      .map((v) => v.id)
    expect(order).toHaveLength(4)

    const unresolved: string[] = []
    for (const id of order) {
      const { candidates } = suggestForVisit(s, id)
      if (candidates.length === 0) {
        unresolved.push(id)
        continue
      }
      const best = candidates[0]
      s = assignVisit(s, id, best.cleanerId, TS)
      const v = s.visits.find((x) => x.id === id)!
      expect(v.cleanerId).toBe(best.cleanerId)
      expect(v.status).toBe('suunniteltu')
      expectNoConstraintViolations(s)
    }

    // Kolme käyntiä sai korvaajan, lemmikkikäynti jäi.
    expect(unresolved).toHaveLength(1)
    const petVisit = s.visits.find((v) => v.id === unresolved[0])!
    expect(customerOf(s, petVisit).hasPets).toBe(true)
    expect(petVisit.status).toBe('vaatii_toimenpiteitä')
    expect(s.log.filter((l) => l.type === 'korvaaja_asetettu')).toHaveLength(3)

    // Vaihtoehtoiset ajat
    const options = suggestAlternativeTimes(s, petVisit.id)
    expect(options).toHaveLength(2)
    expect(`${options[0].date}|${options[0].start}|${options[0].cleanerId}`).not.toBe(
      `${options[1].date}|${options[1].start}|${options[1].cleanerId}`,
    )
    for (const o of options) {
      expect(['2026-12-09', '2026-12-10', '2026-12-11']).toContain(o.date)
      expect(o.end - o.start).toBe(petVisit.end - petVisit.start)
      expect(o.reasons.length).toBeGreaterThan(0)
      const cleaner = s.cleaners.find((c) => c.id === o.cleanerId)!
      expect(cleaner.petsOk).toBe(true)
      const day = s.visits.filter((v) => v.cleanerId === o.cleanerId && v.date === o.date)
      const ev = evaluateDay(cleaner, [
        ...day.map((v) => ({ location: customerOf(s, v).location, start: v.start, end: v.end })),
        { location: customerOf(s, petVisit).location, start: o.start, end: o.end },
      ])
      expect(ev.violations).toEqual([])
    }

    // Siirtoehdotus ja viesti
    const proposed = proposeReschedule(s, petVisit.id, options, TS)
    const pv = proposed.visits.find((v) => v.id === petVisit.id)!
    expect(pv.status).toBe('siirto_ehdotettu')
    expect(pv.cleanerId).toBeNull()
    expect(pv.proposals).toEqual(options)
    expect(proposed.log[proposed.log.length - 1].type).toBe('siirto_ehdotettu')
    expectNoConstraintViolations(proposed)

    const msg = customerMessageDraft(proposed, petVisit.id)
    expect(msg).toContain(`Hei ${customerOf(s, petVisit).name.split(' ')[0]},`)
    expect(msg).toContain('kahta vaihtoehtoista aikaa')
    expect(msg).toContain('1.')
    expect(msg).toContain('2.')
    for (const o of options) expect(msg).toContain(o.cleanerName)
    expect(msg).toMatch(/vastaamalla tähän viestiin/)
  })

  it('ehdotukset huomioivat aiemmin hyväksytyt käynnit', () => {
    const s0 = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
    const [v1, v2] = s0.visits
      .filter((v) => v.status === 'vaatii_toimenpiteitä' && !customerOf(s0, v).hasPets)
      .sort((a, b) => a.start - b.start)
    const best = suggestForVisit(s0, v1.id).candidates[0]
    const s1 = assignVisit(s0, v1.id, best.cleanerId, TS)
    const after = suggestForVisit(s1, v2.id)
    // Valittu siivooja on edelleen mukana vain, jos käynnit mahtuvat yhteen – ja jos on, työaika on kasvanut.
    const before = suggestForVisit(s0, v2.id).candidates.find((c) => c.cleanerId === best.cleanerId)
    const now = after.candidates.find((c) => c.cleanerId === best.cleanerId)
    if (before && now) expect(now.workMinutesAfter).toBeGreaterThan(before.workMinutesAfter)
  })

  it('viesti siivoojan vaihtumisesta: uusi siivooja, sama kellonaika, avainmaininta', () => {
    let s = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
    const visits = s.visits.filter((v) => v.status === 'vaatii_toimenpiteitä').sort((a, b) => a.start - b.start)
    for (const v of visits) {
      const c = suggestForVisit(s, v.id).candidates[0]
      if (c) s = assignVisit(s, v.id, c.cleanerId, TS)
    }
    const assigned = s.visits.filter((v) => visits.some((x) => x.id === v.id) && v.status === 'suunniteltu')
    expect(assigned).toHaveLength(3)
    for (const v of assigned) {
      const msg = customerMessageDraft(s, v.id)
      const cleaner = s.cleaners.find((c) => c.id === v.cleanerId)!
      const customer = customerOf(s, v)
      expect(msg).toContain(`Hei ${customer.name.split(' ')[0]},`)
      expect(msg).toContain(cleaner.name)
      expect(msg).toContain('Kellonaika pysyy ennallaan')
      const hh = String(Math.floor(v.start / 60)).padStart(2, '0')
      const mm = String(v.start % 60).padStart(2, '0')
      expect(msg).toContain(`klo ${hh}:${mm}`)
      const k = customer.keyAccess
      if (k === 'koodilukko') expect(msg).not.toMatch(/avain|kotona/i)
      else if (k === 'asiakas_kotona') expect(msg).toContain('olemaan kotona')
      else expect(msg).toContain('Avaimen luovutus hoidetaan')
    }
    // Ainon avain: vähintään yhdellä käynnillä avainmaininta
    expect(assigned.some((v) => typeof customerOf(s, v).keyAccess === 'object')).toBe(true)
  })
})

describe('assignVisit: virheellisten pyyntöjen hylkäys', () => {
  const s = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
  const open = s.visits.filter((v) => v.status === 'vaatii_toimenpiteitä')
  const pet = open.find((v) => customerOf(s, v).hasPets)!
  const plain = open.find((v) => !customerOf(s, v).hasPets)!

  it('hylkää tuntemattoman käynnin ja siivoojan', () => {
    expect(() => assignVisit(s, 'v-999', 'cl-sari', TS)).toThrow(/Tuntematon käynti/)
    expect(() => assignVisit(s, plain.id, 'cl-ei-ole', TS)).toThrow(/Tuntematon siivooja/)
  })

  it('hylkää poissaolevan siivoojan', () => {
    expect(() => assignVisit(s, plain.id, AINO_ID, TS)).toThrow(/poissa/)
  })

  it('hylkää lemmikkiasiakkaalle siivoojan, joka ei siedä lemmikkejä', () => {
    expect(() => assignVisit(s, pet.id, 'cl-mikko', TS)).toThrow(/lemmikki/)
  })

  it('hylkää käynnin, joka menee päällekkäin siivoojan oman käynnin kanssa', () => {
    expect(() => assignVisit(s, pet.id, 'cl-sari', TS)).toThrow(/ei mahdu/)
  })

  it('hylkää valmiin käynnin ja jo määrätyn siivoojan', () => {
    const done = s.visits.find((v) => v.status === 'valmis')!
    expect(() => assignVisit(s, done.id, 'cl-sari', TS)).toThrow(/Valmista/)
    const planned = s.visits.find((v) => v.status === 'suunniteltu' && v.cleanerId)!
    expect(() => assignVisit(s, planned.id, planned.cleanerId!, TS)).toThrow(/jo määrätty/)
  })

  it('ei muuta tilaa epäonnistuneen pyynnön jälkeen', () => {
    const snapshot = JSON.stringify(s)
    try {
      assignVisit(s, pet.id, 'cl-mikko', TS)
    } catch {
      /* odotettu */
    }
    expect(JSON.stringify(s)).toBe(snapshot)
  })
})

// ---------------------------------------------------------------------------
// Synteettiset tilanteet
// ---------------------------------------------------------------------------

const P: Point = { x: 10, y: 0 }
function cleaner(id: string, o: Partial<Cleaner> = {}): Cleaner {
  return {
    id,
    name: id.toUpperCase(),
    homeArea: 'Kallio',
    home: P,
    workdayStart: 420,
    workdayEnd: 1020,
    maxWorkMinutes: 480,
    petsOk: true,
    ...o,
  }
}
function customer(id: string, o: Partial<Customer> = {}): Customer {
  return {
    id,
    name: `Testi ${id}`,
    area: 'Kallio',
    location: P,
    hasPets: false,
    keyAccess: 'koodilukko',
    extraInstructions: '',
    ...o,
  }
}
function visit(id: string, cu: string, cl: string | null, date: string, start: number, end: number): Visit {
  return { id, customerId: cu, cleanerId: cl, date, start, end, status: cl ? 'suunniteltu' : 'vaatii_toimenpiteitä' }
}
function synth(o: Partial<AppState>): AppState {
  return {
    cleaners: [],
    customers: [customer('c1'), customer('c2')],
    visits: [],
    visitHistory: [],
    absences: [],
    log: [],
    ...o,
  }
}

describe('peräkkäiset hyväksynnät ja työaikaraja', () => {
  const D = '2026-12-08'
  it('toinen päällekkäinen käynti ei enää kelpaa, kun ensimmäinen on hyväksytty', () => {
    const s = synth({
      cleaners: [cleaner('a')],
      visits: [visit('v1', 'c1', null, D, 600, 720), visit('v2', 'c2', null, D, 660, 780)],
    })
    expect(suggestForVisit(s, 'v2').candidates).toHaveLength(1)
    const s1 = assignVisit(s, 'v1', 'a', TS)
    const r = suggestForVisit(s1, 'v2')
    expect(r.candidates).toHaveLength(0)
    expect(r.rejected[0].reason).toMatch(/päällekkäin/)
    expect(() => assignVisit(s1, 'v2', 'a', TS)).toThrow(/päällekkäin/)
  })

  it('480 min ylittävä lisäys hylätään', () => {
    const s = synth({
      cleaners: [cleaner('a')],
      visits: [visit('v1', 'c1', 'a', D, 430, 670), visit('v2', 'c2', null, D, 700, 940)],
    })
    expect(() => assignVisit(s, 'v2', 'a', TS)).toThrow(/työaika ylittyisi/)
  })
})

describe('suggestAlternativeTimes: arkipäivät, sama kellonaika, tuttu siivooja', () => {
  const FRI = '2026-12-11'
  const base = () =>
    synth({
      cleaners: [cleaner('a'), cleaner('b')],
      visits: [visit('v1', 'c1', null, FRI, 720, 840)],
      absences: [
        { cleanerId: 'a', date: FRI },
        { cleanerId: 'b', date: FRI },
      ],
    })

  it('hyppää viikonlopun yli: perjantain jälkeen ma–ke', () => {
    const options = suggestAlternativeTimes(base(), 'v1')
    expect(options).toHaveLength(2)
    for (const o of options) expect(['2026-12-14', '2026-12-15', '2026-12-16']).toContain(o.date)
    expect(options[0].date).not.toBe(options[1].date)
  })

  it('suosii samaa kellonaikaa ja tuttua siivoojaa', () => {
    const s = { ...base(), visitHistory: [{ cleanerId: 'b', customerId: 'c1', visitCount: 3 }] }
    const [first] = suggestAlternativeTimes(s, 'v1')
    expect(first.cleanerId).toBe('b')
    expect(first.start).toBe(720)
    expect(first.date).toBe('2026-12-14')
    expect(first.reasons).toContain('sama kellonaika')
    expect(first.reasons).toContain('käynyt asiakkaalla 3 kertaa')
  })

  it('suosii samaa kellonaikaa toisena päivänä ennen siirtynyttä kellonaikaa', () => {
    const s = base()
    s.cleaners = [cleaner('a')]
    s.absences = [{ cleanerId: 'a', date: FRI }]
    // A:lla on maanantaina käynti 11:00–15:00, joten maanantaina sama kellonaika ei onnistu.
    s.visits = [...s.visits, visit('v2', 'c2', 'a', '2026-12-14', 660, 900)]
    const options = suggestAlternativeTimes(s, 'v1')
    expect(options[0].date).toBe('2026-12-15')
    expect(options[0].start).toBe(720)
    // Toinen vaihtoehto: eri päivä, jolla sama kellonaika onnistuu (ei maanantain siirtynyt aika).
    expect(options[1].date).toBe('2026-12-16')
    expect(options[1].start).toBe(720)
    // Maanantaina sama kellonaika ei onnistu: aika siirtyisi.
    s.absences = [{ cleanerId: 'a', date: FRI }, { cleanerId: 'a', date: '2026-12-15' }, { cleanerId: 'a', date: '2026-12-16' }]
    const onlyMonday = suggestAlternativeTimes(s, 'v1')
    expect(onlyMonday[0].date).toBe('2026-12-14')
    expect(onlyMonday[0].start).not.toBe(720)
    expect(onlyMonday[0].reasons.some((r) => r.startsWith('kellonaika '))).toBe(true)
  })

  it('palauttaa tyhjän, kun ehdokkaita on', () => {
    const s = synth({ cleaners: [cleaner('a')], visits: [visit('v1', 'c1', null, '2026-12-08', 720, 840)] })
    expect(suggestAlternativeTimes(s, 'v1')).toEqual([])
  })

  it('ei ehdota lemmikkiasiakkaalle siivoojaa, joka ei siedä lemmikkejä', () => {
    const s = base()
    s.customers = [customer('c1', { hasPets: true }), customer('c2')]
    s.cleaners = [cleaner('a', { petsOk: false }), cleaner('b')]
    const options = suggestAlternativeTimes(s, 'v1')
    expect(options.length).toBeGreaterThan(0)
    for (const o of options) expect(o.cleanerId).toBe('b')
  })
})

describe('proposeReschedule ja viestiluonnokset', () => {
  const FRI = '2026-12-11'
  const state = () =>
    synth({
      cleaners: [cleaner('a'), cleaner('b')],
      customers: [customer('c1', { name: 'Helena Ahonen' }), customer('c2')],
      visits: [visit('v1', 'c1', null, FRI, 720, 840)],
      absences: [
        { cleanerId: 'a', date: FRI },
        { cleanerId: 'b', date: FRI },
      ],
    })

  it('tallentaa ehdotuksen, vaihtaa tilan ja kirjaa lokiin', () => {
    const s = state()
    const options = suggestAlternativeTimes(s, 'v1')
    const next = proposeReschedule(s, 'v1', options, TS)
    const v = next.visits[0]
    expect(v.status).toBe('siirto_ehdotettu')
    expect(v.proposals).toEqual(options)
    expect(next.log).toHaveLength(1)
    expect(next.log[0]).toMatchObject({ type: 'siirto_ehdotettu', timestamp: TS })
    expect(s.visits[0].status).toBe('vaatii_toimenpiteitä')
  })

  it('hylkää ehdotuksen, joka ei täytä rajoitteita', () => {
    const s = state()
    const bad = { ...suggestAlternativeTimes(s, 'v1')[0], date: FRI } // molemmat poissa perjantaina
    expect(() => proposeReschedule(s, 'v1', bad, TS)).toThrow(/Ehdotus ei kelpaa/)
  })

  it('siirtoviesti: kaksi vaihtoehtoa, pyyntö vahvistaa vastaamalla', () => {
    const s = state()
    const next = proposeReschedule(s, 'v1', suggestAlternativeTimes(s, 'v1'), TS)
    const msg = customerMessageDraft(next, 'v1')
    expect(msg.startsWith('Hei Helena,')).toBe(true)
    expect(msg).toContain('pe 11.12. klo 12:00')
    expect(msg).toMatch(/1\. ma 14\.12\. klo 12:00–14:00/)
    expect(msg).toMatch(/2\. ti 15\.12\. klo 12:00–14:00/)
    expect(msg).toContain('vastaamalla tähän viestiin')
    expect(msg).toContain('Ystävällisin terveisin')
  })

  it('vaihtoviesti: koodilukko ei mainitse avainta, toimisto mainitsee', () => {
    const base = synth({
      cleaners: [cleaner('a', { name: 'Aino' })],
      customers: [customer('c1', { name: 'Helena Ahonen' })],
      visits: [visit('v1', 'c1', null, '2026-12-08', 540, 660)],
    })
    const s1 = assignVisit(base, 'v1', 'a', TS)
    const m1 = customerMessageDraft(s1, 'v1')
    expect(m1).toContain('luoksesi tulee Aino')
    expect(m1).toContain('klo 09:00')
    expect(m1).toContain('Kellonaika pysyy ennallaan (09:00–11:00)')
    expect(m1).not.toMatch(/avain/i)

    const office = { ...base, customers: [customer('c1', { name: 'Helena Ahonen', keyAccess: 'toimisto' as const })] }
    const m2 = customerMessageDraft(assignVisit(office, 'v1', 'a', TS), 'v1')
    expect(m2).toContain('Avaimen luovutus hoidetaan meidän puolestamme')
  })

  it('viestiä ei voi luoda käynnille, jolle ei ole tehty muutosta', () => {
    const s = state()
    expect(() => customerMessageDraft(s, 'v1')).toThrow(/ei ole viestiluonnosta/)
  })
})

describe('koodikatselmoinnin korjaukset', () => {
  const FRI = '2026-12-11'
  const bothAbsent = (visits: Visit[]) =>
    synth({
      cleaners: [cleaner('a'), cleaner('b')],
      customers: [customer('c1'), customer('c2')],
      visits,
      absences: [
        { cleanerId: 'a', date: FRI },
        { cleanerId: 'b', date: FRI },
      ],
    })

  it('proposeReschedule hylkää valmiin käynnin ja käynnin, jolla on tekijä', () => {
    const done: Visit = { ...visit('v1', 'c1', 'a', '2026-12-08', 600, 720), status: 'valmis' }
    const opt = { date: '2026-12-09', start: 600, end: 720, cleanerId: 'b', cleanerName: 'B', score: 50, reasons: [] }
    const s = synth({ cleaners: [cleaner('a'), cleaner('b')], visits: [done] })
    expect(() => proposeReschedule(s, 'v1', opt, TS)).toThrow(/Valmiille/)
    const planned = synth({ cleaners: [cleaner('a'), cleaner('b')], visits: [visit('v1', 'c1', 'a', '2026-12-08', 600, 720)] })
    expect(() => proposeReschedule(planned, 'v1', opt, TS)).toThrow(/ei ole tekijää/)
    expect(planned.visits[0].cleanerId).toBe('a') // ei muutu
  })

  it('vaihtoehtoiset ajat eivät osu asiakkaan toiseen käyntiin, ja siirtoehdotus hylkää sellaisen', () => {
    const s = bothAbsent([visit('v1', 'c1', null, FRI, 720, 840), visit('v2', 'c1', 'a', '2026-12-14', 720, 840)])
    for (const o of suggestAlternativeTimes(s, 'v1')) {
      const overlaps = o.date === '2026-12-14' && o.start < 840 && 720 < o.end
      expect(overlaps).toBe(false)
    }
    const clash = { date: '2026-12-14', start: 780, end: 900, cleanerId: 'b', cleanerName: 'B', score: 50, reasons: [] }
    expect(() => proposeReschedule(s, 'v1', clash, TS)).toThrow(/asiakkaalla on jo käynti/)
  })

  it('allowedDates rajaa ehdotukset annettuihin päiviin', () => {
    const s = bothAbsent([visit('v1', 'c1', null, FRI, 720, 840)])
    const mon = suggestAlternativeTimes(s, 'v1', ['2026-12-14'])
    expect(mon.length).toBeGreaterThan(0)
    for (const o of mon) expect(o.date).toBe('2026-12-14')
    expect(suggestAlternativeTimes(s, 'v1', [FRI])).toEqual([]) // viikon jälkeisiä päiviä ei sallittu
  })

  it('poissaolon peruminen palauttaa käynnin alkuperäiselle, vaikka korvaaja ehti sairastua', () => {
    const D = '2026-12-08'
    let s = synth({ cleaners: [cleaner('a'), cleaner('b')], visits: [visit('v1', 'c1', 'a', D, 600, 720)] })
    s = markAbsent(s, 'a', D, TS)
    s = assignVisit(s, 'v1', 'b', TS)
    s = markAbsent(s, 'b', D, TS)
    const v = s.visits[0]
    expect(v.cleanerId).toBeNull()
    expect(v.releasedFrom).toEqual(['a', 'b'])
    const back = cancelAbsence(s, 'a', D, TS)
    expect(back.visits[0]).toMatchObject({ cleanerId: 'a', status: 'suunniteltu' })
    expect(back.visits[0].releasedFrom).toBeUndefined()
  })

  it('poissaolon peruminen kertoo lokissa, montako käyntiä palautui ja montako jäi, ja siivoaa vanhan linkin', () => {
    const D = '2026-12-08'
    let s = synth({
      cleaners: [cleaner('a'), cleaner('b')],
      visits: [visit('v1', 'c1', 'a', D, 600, 720), visit('v2', 'c2', 'a', D, 780, 900)],
    })
    s = markAbsent(s, 'a', D, TS)
    s = assignVisit(s, 'v1', 'b', TS)
    const back = cancelAbsence(s, 'a', D, TS)
    const entry = back.log[back.log.length - 1]
    expect(entry.description).toContain('1 käyntiä palautui')
    expect(entry.description).toContain('1 jo käsiteltyä käyntiä jäi nykyiselle tilalleen')
    const v1 = back.visits.find((v) => v.id === 'v1')!
    expect(v1.cleanerId).toBe('b')
    expect(v1.releasedFrom).toBeUndefined()
    expect(back.visits.find((v) => v.id === 'v2')).toMatchObject({ cleanerId: 'a', status: 'suunniteltu' })
  })

  it('siirtoehdotus säilyy, kun poissaolo perutaan', () => {
    const D = '2026-12-08'
    let s = synth({ cleaners: [cleaner('a'), cleaner('b')], visits: [visit('v1', 'c1', 'a', D, 600, 720)] })
    s = markAbsent(s, 'a', D, TS)
    const opt = { date: '2026-12-09', start: 600, end: 720, cleanerId: 'b', cleanerName: 'B', score: 50, reasons: [] }
    s = proposeReschedule(s, 'v1', opt, TS)
    const back = cancelAbsence(s, 'a', D, TS)
    expect(back.visits[0]).toMatchObject({ status: 'siirto_ehdotettu', cleanerId: null })
    expect(back.visits[0].proposals).toHaveLength(1)
    expect(back.visits[0].releasedFrom).toBeUndefined()
  })

  it('rankReplacements antaa saman tuloksen valmiilla hakurakenteella', () => {
    const s = synth({
      cleaners: [cleaner('a'), cleaner('b')],
      visits: [visit('v1', 'c1', null, '2026-12-08', 600, 720), visit('v2', 'c2', 'a', '2026-12-08', 780, 900)],
    })
    const v = s.visits[0]
    expect(rankReplacements(v, s, buildPlanningIndex(s))).toEqual(rankReplacements(v, s))
  })
})
