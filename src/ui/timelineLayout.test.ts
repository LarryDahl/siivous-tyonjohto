import { describe, expect, it } from 'vitest'
import type { Customer, Visit } from '../domain/types'
import { assignLanes, pct, travelSegments } from './timelineLayout'

function visit(id: string, start: number, end: number, customerId = 'c'): Visit {
  return { id, customerId, cleanerId: null, date: '2026-12-08', start, end, status: 'vaatii_toimenpiteitä' }
}
const customer = (id: string, x: number): Customer => ({
  id,
  name: id,
  area: 'Kallio',
  location: { x, y: 0 },
  hasPets: false,
  keyAccess: 'koodilukko',
  extraInstructions: '',
})

describe('pct', () => {
  it('07:00 = 0 %, 12:00 = 50 %, 17:00 = 100 %, rajojen ulkopuolella leikataan', () => {
    expect(pct(420)).toBe(0)
    expect(pct(720)).toBe(50)
    expect(pct(1020)).toBe(100)
    expect(pct(0)).toBe(0)
    expect(pct(1200)).toBe(100)
  })
})

describe('assignLanes', () => {
  it('limittäiset käynnit eri kaistoille, peräkkäiset samalle', () => {
    const { lanes, laneCount } = assignLanes([visit('a', 480, 570), visit('b', 500, 600), visit('c', 570, 660)])
    expect(lanes.get('a')).toBe(0)
    expect(lanes.get('b')).toBe(1)
    expect(lanes.get('c')).toBe(0)
    expect(laneCount).toBe(2)
  })

  it('tyhjä lista antaa yhden kaistan', () => {
    expect(assignLanes([]).laneCount).toBe(1)
  })
})

describe('travelSegments', () => {
  const customers = new Map([customer('a', 0), customer('b', 5)].map((c) => [c.id, c]))
  const home = { home: { x: 0, y: 0 } }

  it('luo kotimatkat ja käyntien välisen siirtymän', () => {
    const segs = travelSegments(home, [visit('1', 480, 570, 'a'), visit('2', 660, 750, 'b')], customers)
    expect(segs.map((s) => s.kind)).toEqual(['home', 'between', 'home'])
    // a on kotona: 5 min; a→b 5 km = 30 min; b→koti 30 min
    expect(segs[0]).toMatchObject({ start: 475, end: 480, minutes: 5 })
    expect(segs[1]).toMatchObject({ start: 570, end: 600, minutes: 30 })
    expect(segs[2]).toMatchObject({ start: 750, end: 780, minutes: 30 })
  })

  it('ei siirtymiä ilman käyntejä', () => {
    expect(travelSegments(home, [], customers)).toEqual([])
  })
})
