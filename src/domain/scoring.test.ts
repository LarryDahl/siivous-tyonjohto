import { describe, expect, it } from 'vitest'
import { AINO_ID, AINO_SICK_ABSENCE, DEMO_TUESDAY, generateDemoData } from '../data/demoData'
import { familiarityPoints, rankReplacements, travelPoints } from './scoring'
import type { Cleaner, Customer, KeyAccess, PlanningState, Point, Visit } from './types'

const DATE = '2026-12-08'
const C: Point = { x: 10, y: 0 } // kohdeasiakkaan sijainti
const H: Point = { x: 0, y: 0 } // 10 km päässä C:stä → 50 min siirtymä

function cleaner(id: string, home: Point = C, o: Partial<Cleaner> = {}): Cleaner {
  return {
    id,
    name: id,
    homeArea: 'Kallio',
    home,
    workdayStart: 420,
    workdayEnd: 1020,
    maxWorkMinutes: 480,
    petsOk: true,
    ...o,
  }
}
function customer(id: string, location: Point, o: Partial<Customer> = {}): Customer {
  return {
    id,
    name: id,
    area: 'Kallio',
    location,
    hasPets: false,
    keyAccess: 'koodilukko',
    extraInstructions: '',
    ...o,
  }
}
function visit(id: string, customerId: string, cleanerId: string | null, start: number, end: number): Visit {
  return { id, customerId, cleanerId, date: DATE, start, end, status: 'suunniteltu' }
}

/** Kohdekäynti: sairastunut siivooja, asiakas "cu" pisteessä C, 12:00–14:00. */
const target = visit('target', 'cu', 'sick', 720, 840)

function state(o: Partial<PlanningState> & { cleaners: Cleaner[] }): PlanningState {
  return {
    customers: [customer('cu', C)],
    visits: [target],
    visitHistory: [],
    absences: [{ cleanerId: 'sick', date: DATE }],
    ...o,
    cleaners: [cleaner('sick'), ...o.cleaners],
  }
}

describe('ehdottomat rajoitteet', () => {
  it('hylkää poissaolevan siivoojan ja palauttaa syyn', () => {
    const s = state({
      cleaners: [cleaner('a'), cleaner('b')],
      absences: [
        { cleanerId: 'sick', date: DATE },
        { cleanerId: 'b', date: DATE },
      ],
    })
    const r = rankReplacements(target, s)
    expect(r.candidates.map((c) => c.cleanerId)).toEqual(['a'])
    expect(r.rejected.find((x) => x.cleanerId === 'b')?.reason).toBe('poissa kyseisenä päivänä')
  })

  it('poissaolo toisena päivänä ei estä', () => {
    const s = state({
      cleaners: [cleaner('a')],
      absences: [
        { cleanerId: 'sick', date: DATE },
        { cleanerId: 'a', date: '2026-12-09' },
      ],
    })
    expect(rankReplacements(target, s).candidates.map((c) => c.cleanerId)).toEqual(['a'])
  })

  it('hylkää lemmikkiasiakkaalle siivoojan, jonka petsOk on false', () => {
    const s = state({
      customers: [customer('cu', C, { hasPets: true })],
      cleaners: [cleaner('ok'), cleaner('noPets', C, { petsOk: false })],
    })
    const r = rankReplacements(target, s)
    expect(r.candidates.map((c) => c.cleanerId)).toEqual(['ok'])
    expect(r.rejected.find((x) => x.cleanerId === 'noPets')?.reason).toMatch(/lemmikki/)
  })

  it('lemmikitön asiakas sopii petsOk=false -siivoojalle', () => {
    const s = state({ cleaners: [cleaner('noPets', C, { petsOk: false })] })
    expect(rankReplacements(target, s).candidates).toHaveLength(1)
  })

  it('hylkää, jos käynti menee päällekkäin siivoojan oman käynnin kanssa', () => {
    const s = state({
      customers: [customer('cu', C), customer('x', C)],
      cleaners: [cleaner('a')],
      visits: [target, visit('v1', 'x', 'a', 780, 900)],
    })
    const r = rankReplacements(target, s)
    expect(r.candidates).toHaveLength(0)
    expect(r.rejected.find((x) => x.cleanerId === 'a')?.reason).toMatch(/päällekkäin/)
  })

  it('hylkää, jos kotiin ei ehditä ennen työpäivän loppua', () => {
    const late = visit('late', 'cu', 'sick', 900, 1015) // koti 5 min → 1020 + 0? 1015 + 5 = 1020 ok
    const later = visit('later', 'cu', 'sick', 900, 1016)
    expect(
      rankReplacements(late, state({ cleaners: [cleaner('a')], visits: [late] })).candidates,
    ).toHaveLength(1)
    const r = rankReplacements(later, state({ cleaners: [cleaner('a')], visits: [later] }))
    expect(r.candidates).toHaveLength(0)
    expect(r.rejected.find((x) => x.cleanerId === 'a')?.reason).toMatch(/liian myöhään/)
  })

  it('ei ota käynnin nykyistä, työssä olevaa siivoojaa ehdokkaaksi', () => {
    const own = visit('target', 'cu', 'a', 720, 840)
    const s = state({ cleaners: [cleaner('a'), cleaner('b')], visits: [own], absences: [] })
    const r = rankReplacements(own, s)
    expect(r.candidates.map((c) => c.cleanerId)).toContain('b')
    expect(r.candidates.map((c) => c.cleanerId)).not.toContain('a')
    expect(r.rejected.map((c) => c.cleanerId)).not.toContain('a')
  })
})

describe('työaikaraja 480 min', () => {
  // Siivoojan koti on asiakkaan luona: siirtymä kotoa ja kotiin on 5 + 5 min.
  it('tasan 480 min on sallittu', () => {
    const v = visit('t', 'cu', 'sick', 480, 950) // 470 + 10 = 480
    const r = rankReplacements(v, state({ cleaners: [cleaner('a')], visits: [v] }))
    expect(r.rejected.filter((x) => x.cleanerId === 'a')).toEqual([])
    expect(r.candidates[0].workMinutesAfter).toBe(480)
  })

  it('485 min hylätään', () => {
    const v = visit('t', 'cu', 'sick', 480, 955) // 475 + 10 = 485
    const r = rankReplacements(v, state({ cleaners: [cleaner('a')], visits: [v] }))
    expect(r.candidates).toHaveLength(0)
    const rej = r.rejected.find((x) => x.cleanerId === 'a')!
    expect(rej.reason).toBe('päivän työaika ylittyisi: 8 h 5 min / 8 h')
  })

  it('raja koskee myös olemassa olevia käyntejä', () => {
    // Olemassa 240 min ja uusi 240 min, kaikki samassa pisteessä: 480 + 5 + 5 + 5 = 495
    const v = visit('t', 'cu', 'sick', 700, 940)
    const s = state({
      customers: [customer('cu', C), customer('x', C)],
      cleaners: [cleaner('a')],
      visits: [v, visit('v1', 'x', 'a', 430, 670)],
    })
    const r = rankReplacements(v, s)
    expect(r.candidates).toHaveLength(0)
    expect(r.rejected.find((x) => x.cleanerId === 'a')?.reason).toBe(
      'päivän työaika ylittyisi: 8 h 15 min / 8 h',
    )
  })
})

describe('siirtymien vaikutus aikaikkunaan', () => {
  // Olemassa oleva käynti pisteessä H päättyy 11:30 (690). H–C on 50 min.
  const make = (start: number) => {
    const v = visit('t', 'cu', 'sick', start, start + 120)
    const s = state({
      customers: [customer('cu', C), customer('x', H)],
      cleaners: [cleaner('a', H)],
      visits: [v, visit('v1', 'x', 'a', 540, 690)],
    })
    return { v, s }
  }

  it('hyväksyy, kun siirtymä mahtuu tasan (690 + 50 = 740)', () => {
    const { v, s } = make(740)
    expect(rankReplacements(v, s).candidates.map((c) => c.cleanerId)).toEqual(['a'])
  })

  it('hylkää, kun siirtymä ei mahdu (735 < 740)', () => {
    const { v, s } = make(735)
    const r = rankReplacements(v, s)
    expect(r.candidates).toHaveLength(0)
    expect(r.rejected.find((x) => x.cleanerId === 'a')?.reason).toMatch(/siirtymä ei mahdu/)
  })

  it('huomioi myös siirtymän seuraavalle käynnille', () => {
    // Uusi käynti C:ssä 540–660; seuraava käynti H:ssa: 660 + 50 = 710
    const v = visit('t', 'cu', 'sick', 540, 660)
    const mk = (nextStart: number) =>
      state({
        customers: [customer('cu', C), customer('x', H)],
        cleaners: [cleaner('a', C)],
        visits: [v, visit('v1', 'x', 'a', nextStart, nextStart + 120)],
      })
    expect(rankReplacements(v, mk(700)).candidates).toHaveLength(0)
    expect(rankReplacements(v, mk(710)).candidates).toHaveLength(1)
  })

  it('huomioi siirtymän kotoa ensimmäiselle käynnille', () => {
    // Koti H, kohde C: 7:00 + 50 min = 7:50 = 470
    const mk = (start: number) => {
      const v = visit('t', 'cu', 'sick', start, start + 120)
      return { v, s: state({ cleaners: [cleaner('a', H)], visits: [v] }) }
    }
    const ok = mk(470)
    const bad = mk(465)
    expect(rankReplacements(ok.v, ok.s).candidates).toHaveLength(1)
    expect(rankReplacements(bad.v, bad.s).candidates).toHaveLength(0)
  })

  it('lisäsiirtymä lasketaan päivään ilman tätä käyntiä', () => {
    // X pisteessä C 480–600, koti H. Lisäys samaan pisteeseen: X→cu 5 min, cu→H 50 vs X→H 50.
    const s = state({
      customers: [customer('cu', C), customer('x', C)],
      cleaners: [cleaner('a', H)],
      visits: [target, visit('v1', 'x', 'a', 480, 600)],
    })
    const c = rankReplacements(target, s).candidates[0]
    expect(c.addedTravelMinutes).toBe(5)
    expect(c.reasons).toContain('+5 min siirtymä')
    expect(c.breakdown.travel).toBeCloseTo(40 * (1 - 5 / 60), 5)
  })
})

describe('pisteytyksen osat', () => {
  it('familiarityPoints: 0→0, 1→15, 2→22.5, ≥3→30', () => {
    expect([0, 1, 2, 3, 4, 10].map(familiarityPoints)).toEqual([0, 15, 22.5, 30, 30, 30])
  })

  it('travelPoints: 0 min = 40, 30 min = 20, ≥60 min = 0', () => {
    expect(travelPoints(0)).toBe(40)
    expect(travelPoints(30)).toBe(20)
    expect(travelPoints(60)).toBe(0)
    expect(travelPoints(120)).toBe(0)
  })

  it('avain: koodilukko ja asiakas kotona = 20 p', () => {
    for (const k of ['koodilukko', 'asiakas_kotona'] as KeyAccess[]) {
      const s = state({ customers: [customer('cu', C, { keyAccess: k })], cleaners: [cleaner('a')] })
      expect(rankReplacements(target, s).candidates[0].breakdown.key).toBe(20)
    }
  })

  it('avain: toimisto = 10 p ja perustelu', () => {
    const s = state({ customers: [customer('cu', C, { keyAccess: 'toimisto' })], cleaners: [cleaner('a')] })
    const c = rankReplacements(target, s).candidates[0]
    expect(c.breakdown.key).toBe(10)
    expect(c.reasons).toContain('avain noudettava toimistolta')
  })

  it('avain: ehdokkaalla itsellään = 20 p', () => {
    const s = state({
      customers: [customer('cu', C, { keyAccess: { holderCleanerId: 'a' } })],
      cleaners: [cleaner('a')],
    })
    const c = rankReplacements(target, s).candidates[0]
    expect(c.breakdown.key).toBe(20)
    expect(c.reasons).toContain('avain ehdokkaalla itsellään')
  })

  it('avain: poissaolevalla siivoojalla = 0 p ja perustelu', () => {
    const s = state({
      customers: [customer('cu', C, { keyAccess: { holderCleanerId: 'sick' } })],
      cleaners: [cleaner('a')],
    })
    const c = rankReplacements(target, s).candidates[0]
    expect(c.breakdown.key).toBe(0)
    expect(c.reasons).toContain('avain sairastuneella siivoojalla – sovi nouto')
  })

  it('tuttuus: perustelu kertoo käyntikerrat', () => {
    const s = state({
      cleaners: [cleaner('a')],
      visitHistory: [{ cleanerId: 'a', customerId: 'cu', visitCount: 4 }],
    })
    const c = rankReplacements(target, s).candidates[0]
    expect(c.breakdown.familiarity).toBe(30)
    expect(c.reasons).toContain('käynyt asiakkaalla 4 kertaa')
  })

  it('kuormitus: vähemmän työaikaa = enemmän pisteitä, perustelussa työaika', () => {
    const s = state({
      customers: [customer('cu', C), customer('x', C)],
      cleaners: [cleaner('busy'), cleaner('free')],
      visits: [target, visit('v1', 'x', 'busy', 450, 630)],
    })
    const r = rankReplacements(target, s)
    const busy = r.candidates.find((c) => c.cleanerId === 'busy')!
    const free = r.candidates.find((c) => c.cleanerId === 'free')!
    expect(free.breakdown.load).toBeGreaterThan(busy.breakdown.load)
    // free: 120 + 5 + 5 = 130 min
    expect(free.workMinutesAfter).toBe(130)
    expect(free.breakdown.load).toBeCloseTo(10 * (1 - 130 / 480), 5)
    expect(free.reasons).toContain('päivän työaika 2 h 10 min / 8 h')
  })
})

describe('järjestys selkeässä tapauksessa', () => {
  it('tuttu, lähellä asuva ja avaimellinen voittaa; kaukainen ja tuntematon häviää', () => {
    const s = state({
      customers: [customer('cu', C, { keyAccess: { holderCleanerId: 'best' } })],
      cleaners: [cleaner('worst', H), cleaner('best', C), cleaner('mid', C)],
      visitHistory: [
        { cleanerId: 'best', customerId: 'cu', visitCount: 5 },
        { cleanerId: 'mid', customerId: 'cu', visitCount: 1 },
      ],
    })
    const r = rankReplacements(target, s)
    expect(r.candidates.map((c) => c.cleanerId)).toEqual(['best', 'mid', 'worst'])
    const [best, mid, worst] = r.candidates
    expect(best.score).toBeGreaterThan(mid.score)
    expect(mid.score).toBeGreaterThan(worst.score)
    for (const c of r.candidates) {
      expect(c.score).toBeGreaterThanOrEqual(0)
      expect(c.score).toBeLessThanOrEqual(100)
      expect(c.reasons.length).toBeGreaterThan(0)
    }
    // best: lisäsiirtymä 10 min → 33.3 + tuttuus 30 + avain 20 + kuorma 10·(1 − 130/480) = 7.3
    expect(best.score).toBeCloseTo(33.3 + 30 + 20 + 7.3, 0)
  })

  it('tasapisteissä järjestys on vakaa (tunnisteen mukaan)', () => {
    const s = state({ cleaners: [cleaner('b'), cleaner('a')] })
    expect(rankReplacements(target, s).candidates.map((c) => c.cleanerId)).toEqual(['a', 'b'])
  })

  it('ei muuta annettua tilaa', () => {
    const s = state({ cleaners: [cleaner('a')] })
    const snapshot = JSON.stringify(s)
    rankReplacements(target, s)
    expect(JSON.stringify(s)).toBe(snapshot)
  })
})

describe('demotilanne: tiistai 8.12.2026, Aino sairastuu', () => {
  const data = generateDemoData()
  const sick: PlanningState = { ...data, absences: [AINO_SICK_ABSENCE] }
  const ainoVisits = data.visits.filter((v) => v.cleanerId === AINO_ID && v.date === DEMO_TUESDAY)
  const customerOf = (v: Visit) => data.customers.find((c) => c.id === v.customerId)!

  it('lemmikkikäynnille ei löydy ehdokasta ja jokaiselle hylkäykselle on syy', () => {
    const pet = ainoVisits.find((v) => customerOf(v).hasPets)!
    const r = rankReplacements(pet, sick)
    expect(r.candidates).toEqual([])
    expect(r.rejected).toHaveLength(data.cleaners.length)
    expect(r.rejected.find((x) => x.cleanerId === AINO_ID)?.reason).toBe('poissa kyseisenä päivänä')
    // lemmikkejä sietämättömät hylätään lemmikin vuoksi, sietävät aikataulun vuoksi
    for (const c of data.cleaners.filter((c) => c.id !== AINO_ID)) {
      const reason = r.rejected.find((x) => x.cleanerId === c.id)!.reason
      expect(reason).toMatch(c.petsOk ? /ei mahdu/ : /lemmikki/)
    }
  })

  it('muille Ainon käynneille löytyy ehdokkaita, paras ensin', () => {
    const others = ainoVisits.filter((v) => !customerOf(v).hasPets)
    expect(others.length).toBeGreaterThanOrEqual(3)
    for (const v of others) {
      const { candidates } = rankReplacements(v, sick)
      expect(candidates.length).toBeGreaterThan(0)
      for (let i = 1; i < candidates.length; i++) {
        expect(candidates[i - 1].score).toBeGreaterThanOrEqual(candidates[i].score)
      }
    }
  })

  it('Ainolla olevan avaimen asiakkaalla avainpisteet ovat 0', () => {
    const keyed = ainoVisits.filter((v) => {
      const k = customerOf(v).keyAccess
      return typeof k === 'object' && k.holderCleanerId === AINO_ID
    })
    expect(keyed.length).toBeGreaterThanOrEqual(1)
    for (const v of keyed) {
      for (const c of rankReplacements(v, sick).candidates) {
        expect(c.breakdown.key).toBe(0)
        expect(c.reasons).toContain('avain sairastuneella siivoojalla – sovi nouto')
      }
    }
  })
})
