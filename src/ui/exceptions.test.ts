import { describe, expect, it } from 'vitest'
import { AINO_ID, DEMO_TUESDAY, generateDemoData } from '../data/demoData'
import { assignVisit, markAbsent, markMessageSent, proposeReschedule, suggestAlternativeTimes, suggestForVisit } from '../domain/reassign'
import { rankReplacements } from '../domain/scoring'
import type { AppState } from '../domain/types'
import {
  alertText,
  categorize,
  eventsForDate,
  exceptionSummary,
  mostCommonRejection,
  noCandidateMessage,
  openVisits,
  summaryText,
} from './exceptions'

const TS = '2026-12-08T06:30:00'
const demo: AppState = generateDemoData()

describe('poikkeustilanteen yhteenveto', () => {
  it('ilman poissaoloja ei ole poikkeuksia', () => {
    const s = exceptionSummary(demo, DEMO_TUESDAY)
    expect(s).toMatchObject({ open: 0, assigned: 0, proposed: 0, total: 0, absentNames: [] })
  })

  it('Ainon poissaolo: hälytysteksti ja avoimet käynnit aikajärjestyksessä', () => {
    const s0 = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
    const s = exceptionSummary(s0, DEMO_TUESDAY)
    expect(s.open).toBe(4)
    expect(alertText(s)).toBe('Ainon poissaolo: 4 käyntiä vaatii toimenpiteitä')
    const open = openVisits(s0, DEMO_TUESDAY)
    expect(open.map((v) => v.start)).toEqual([...open.map((v) => v.start)].sort((a, b) => a - b))
  })

  it('käsittelyn jälkeen yhteenveto: korvaajalle ja siirtoehdotus', () => {
    let st = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
    for (const v of openVisits(st, DEMO_TUESDAY)) {
      const best = suggestForVisit(st, v.id).candidates[0]
      if (best) {
        st = assignVisit(st, v.id, best.cleanerId, TS)
      } else {
        st = proposeReschedule(st, v.id, suggestAlternativeTimes(st, v.id), TS)
      }
    }
    const s = exceptionSummary(st, DEMO_TUESDAY)
    expect(s).toMatchObject({ open: 0, assigned: 3, proposed: 1, total: 4 })
    expect(summaryText(s)).toBe('Kaikki 4 käyntiä käsitelty: 3 korvaajalle, 1 siirtoehdotus.')
    expect(summaryText({ ...s, total: 5, assigned: 3, proposed: 2 })).toBe(
      'Kaikki 5 käyntiä käsitelty: 3 korvaajalle, 2 siirtoehdotusta.',
    )
  })

  it('genetiivi ja yksikkö', () => {
    expect(alertText({ open: 1, assigned: 0, proposed: 0, total: 1, absentNames: ['Aino', 'Mikko'] })).toBe(
      'Ainon ja Mikon poissaolo: 1 käynti vaatii toimenpiteitä',
    )
  })
})

describe('hylkäysten luokittelu ja ei-ehdokasta-viesti', () => {
  const st = markAbsent(demo, AINO_ID, DEMO_TUESDAY, TS)
  const pet = openVisits(st, DEMO_TUESDAY).find((v) => st.customers.find((c) => c.id === v.customerId)!.hasPets)!
  const { rejected, candidates } = rankReplacements(pet, st)

  it('luokittelee syyt', () => {
    expect(categorize('poissa kyseisenä päivänä')).toBe('poissa')
    expect(categorize('asiakkaalla on lemmikki, siivooja ei siedä lemmikkejä')).toBe('lemmikki')
    expect(categorize('käynti ei mahdu päivään: käynnit menevät päällekkäin')).toBe('aikataulu')
    expect(categorize('päivän työaika ylittyisi: 8 h 5 min / 8 h')).toBe('tyoaika')
  })

  it('lemmikkikäynnillä yleisin syy on lemmikki ja viesti selittää varatut lemmikkisiivoojat', () => {
    expect(candidates).toHaveLength(0)
    expect(mostCommonRejection(rejected)?.category).toBe('lemmikki')
    const msg = noCandidateMessage(rejected, true)
    expect(msg).toContain('Kukaan ei voi ottaa tätä käyntiä.')
    expect(msg).toContain('lemmikki')
    expect(msg).toContain('varattuja')
    expect(msg).toContain('Yleisin hylkäyssyy')
  })
})

describe('eventsForDate', () => {
  it('suodattaa päivän tapahtumat aikajärjestykseen', () => {
    let st = markAbsent(demo, AINO_ID, DEMO_TUESDAY, '2026-12-08T07:00:00')
    const v = openVisits(st, DEMO_TUESDAY)[0]
    const best = suggestForVisit(st, v.id).candidates[0]
    st = assignVisit(st, v.id, best.cleanerId, '2026-12-08T07:05:00')
    st = markMessageSent(st, v.id, '2026-12-08T07:06:00')
    const events = eventsForDate(st.log, DEMO_TUESDAY)
    expect(events.map((e) => e.type)).toEqual(['sairastuminen', 'korvaaja_asetettu', 'viesti_lahetetty'])
    expect(eventsForDate(st.log, '2026-12-09')).toEqual([])
    expect(events[2].visitId).toBe(v.id)
  })
})
