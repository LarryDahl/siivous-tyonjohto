import { describe, expect, it } from 'vitest'
import { evaluateDay } from '../domain/travel'
import type { Cleaner, Customer, Visit } from '../domain/types'
import {
  AINO_ID,
  AINO_SICK_ABSENCE,
  AINO_TUESDAY_VISIT_MINUTES,
  DEMO_DATES,
  DEMO_TUESDAY,
  generateDemoData,
} from './demoData'

const data = generateDemoData()
const cleanerById = new Map(data.cleaners.map((c) => [c.id, c]))
const customerById = new Map(data.customers.map((c) => [c.id, c]))

function stopsOf(visits: Visit[]) {
  return visits.map((v) => ({
    location: customerById.get(v.customerId)!.location,
    start: v.start,
    end: v.end,
  }))
}

/** Siivoojan käynnit yhdeltä päivältä aikajärjestyksessä. */
function dayVisits(cleanerId: string, date: string): Visit[] {
  return data.visits
    .filter((v) => v.cleanerId === cleanerId && v.date === date)
    .sort((a, b) => a.start - b.start)
}

/**
 * Testin apufunktio: ketkä siivoojat voisivat ottaa käynnin, kun poissaolevat
 * on poistettu? (Avainten saatavuutta ei huomioida.)
 */
function replacements(visit: Visit, absentIds: string[]): Cleaner[] {
  const customer = customerById.get(visit.customerId)!
  return data.cleaners.filter((c) => {
    if (c.id === visit.cleanerId || absentIds.includes(c.id)) return false
    if (customer.hasPets && !c.petsOk) return false
    const stops = [...stopsOf(dayVisits(c.id, visit.date)), ...stopsOf([visit])]
    return evaluateDay(c, stops).violations.length === 0
  })
}

describe('demodata: perusrakenne', () => {
  it('on deterministinen', () => {
    expect(generateDemoData()).toEqual(data)
  })

  it('sisältää 10 siivoojaa ja 50 asiakasta', () => {
    expect(data.cleaners).toHaveLength(10)
    expect(data.customers).toHaveLength(50)
    expect(data.cleaners.find((c) => c.name === 'Aino')?.id).toBe(AINO_ID)
  })

  it('käynnit ovat ma–pe viikolla 7.–11.12.2026', () => {
    for (const v of data.visits) {
      expect(DEMO_DATES).toContain(v.date)
      const weekday = new Date(`${v.date}T00:00:00Z`).getUTCDay()
      expect(weekday).toBeGreaterThanOrEqual(1)
      expect(weekday).toBeLessThanOrEqual(5)
    }
    expect(new Date(`${DEMO_TUESDAY}T00:00:00Z`).getUTCDay()).toBe(2)
  })

  it('käyntejä on 2–3 päivässä ja kesto 2–4 h (Ainon tiistai poikkeus)', () => {
    for (const cleaner of data.cleaners) {
      for (const date of DEMO_DATES) {
        const list = dayVisits(cleaner.id, date)
        const ainoTue = cleaner.id === AINO_ID && date === DEMO_TUESDAY
        if (ainoTue) {
          expect(list.length).toBeGreaterThanOrEqual(4)
          for (const v of list) expect(v.end - v.start).toBe(AINO_TUESDAY_VISIT_MINUTES)
        } else {
          expect(list.length).toBeGreaterThanOrEqual(2)
          expect(list.length).toBeLessThanOrEqual(3)
          for (const v of list) {
            expect(v.end - v.start).toBeGreaterThanOrEqual(120)
            expect(v.end - v.start).toBeLessThanOrEqual(240)
          }
        }
      }
    }
  })

  it('lemmikillisillä asiakkailla käy vain lemmikkejä sietävä siivooja', () => {
    for (const v of data.visits) {
      if (customerById.get(v.customerId)!.hasPets) {
        expect(cleanerById.get(v.cleanerId!)!.petsOk).toBe(true)
      }
    }
  })

  it('avainten haltijat ovat olemassa olevia siivoojia', () => {
    for (const c of data.customers) {
      if (typeof c.keyAccess === 'object') expect(cleanerById.has(c.keyAccess.holderCleanerId)).toBe(true)
    }
  })
})

describe('demodata: aikataulujen kelpoisuus', () => {
  it('yhdelläkään siivoojalla ei ole päällekkäisiä käyntejä', () => {
    for (const cleaner of data.cleaners) {
      for (const date of DEMO_DATES) {
        const list = dayVisits(cleaner.id, date)
        for (let i = 1; i < list.length; i++) {
          expect(list[i].start, `${cleaner.name} ${date}`).toBeGreaterThanOrEqual(list[i - 1].end)
        }
      }
    }
  })

  it('päivän työaika (käynnit + siirtymät) ei ylitä 480 min', () => {
    for (const cleaner of data.cleaners) {
      expect(cleaner.maxWorkMinutes).toBe(480)
      for (const date of DEMO_DATES) {
        const ev = evaluateDay(cleaner, stopsOf(dayVisits(cleaner.id, date)))
        expect(ev.workMinutes, `${cleaner.name} ${date}`).toBeLessThanOrEqual(480)
      }
    }
  })

  it('siirtymät mahtuvat käyntien väliin ja päivä pysyy klo 7–17', () => {
    for (const cleaner of data.cleaners) {
      for (const date of DEMO_DATES) {
        const ev = evaluateDay(cleaner, stopsOf(dayVisits(cleaner.id, date)))
        expect(ev.violations, `${cleaner.name} ${date}`).toEqual([])
      }
    }
  })
})

describe('demotilanne: tiistai 8.12.2026, Aino sairastuu', () => {
  const ainoVisits = dayVisits(AINO_ID, DEMO_TUESDAY)
  const absent = [AINO_SICK_ABSENCE.cleanerId]

  it('Ainolla on vähintään 4 käyntiä jakautuneena koko päivälle', () => {
    expect(ainoVisits.length).toBeGreaterThanOrEqual(4)
    expect(ainoVisits[0].start).toBeLessThanOrEqual(9 * 60)
    expect(ainoVisits[ainoVisits.length - 1].end).toBeGreaterThanOrEqual(15 * 60)
    for (let i = 1; i < ainoVisits.length; i++) {
      expect(ainoVisits[i].start - ainoVisits[i - 1].end).toBeLessThanOrEqual(120)
    }
  })

  it('vähintään yhden Ainon asiakkaan avain on Ainolla', () => {
    const keyed = ainoVisits.filter((v) => {
      const k = customerById.get(v.customerId)!.keyAccess
      return typeof k === 'object' && k.holderCleanerId === AINO_ID
    })
    expect(keyed.length).toBeGreaterThanOrEqual(1)
  })

  it('useimmille käynneille löytyy korvaaja, yhdelle ei: lemmikkiasiakas', () => {
    const uncovered = ainoVisits.filter((v) => replacements(v, absent).length === 0)
    expect(uncovered).toHaveLength(1)
    const customer: Customer = customerById.get(uncovered[0].customerId)!
    expect(customer.hasPets).toBe(true)
    expect(ainoVisits.length - uncovered.length).toBeGreaterThanOrEqual(3)
  })

  it('lemmikkikäynnin aikaan kaikki muut lemmikkejä sietävät ovat varattuja', () => {
    const petVisit = ainoVisits.find((v) => customerById.get(v.customerId)!.hasPets)!
    const others = data.cleaners.filter((c) => c.petsOk && c.id !== AINO_ID)
    expect(others.length).toBeGreaterThanOrEqual(3)
    for (const c of others) {
      const overlaps = dayVisits(c.id, DEMO_TUESDAY).some((v) => v.start < petVisit.end && v.end > petVisit.start)
      expect(overlaps, c.name).toBe(true)
    }
  })

  it('Ainon sairastuminen ei ole valmiiksi poissaolot-listassa', () => {
    expect(data.absences).toEqual([])
  })
})
