import { describe, expect, it } from 'vitest'
import { distanceKm, evaluateDay, travelMinutes } from './travel'

describe('travelMinutes', () => {
  it('sama paikka = 5 min (kiinteä osa)', () => {
    expect(travelMinutes({ x: 3, y: 3 }, { x: 3, y: 3 })).toBe(5)
  })

  it('km × 1.4 / 20 × 60 + 5, pyöristys ylös 5 minuuttiin', () => {
    // 1 km: 4.2 + 5 = 9.2 → 10
    expect(travelMinutes({ x: 0, y: 0 }, { x: 1, y: 0 })).toBe(10)
    // 5 km: 21 + 5 = 26 → 30
    expect(travelMinutes({ x: 0, y: 0 }, { x: 5, y: 0 })).toBe(30)
    // 10 km: 42 + 5 = 47 → 50
    expect(travelMinutes({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(50)
    // 3-4-5 kolmio: 5 km linnuntietä
    expect(travelMinutes({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(30)
  })

  it('tasan 5 minuutin rajalle osuva arvo ei pyöristy seuraavaan', () => {
    // d = 15 / 4.2 km → raaka arvo tasan 20 min
    expect(travelMinutes({ x: 0, y: 0 }, { x: 15 / 4.2, y: 0 })).toBe(20)
  })

  it('on symmetrinen ja viiden minuutin monikerta', () => {
    const a = { x: 1.3, y: 7.7 }
    const b = { x: -4.2, y: 2.1 }
    expect(travelMinutes(a, b)).toBe(travelMinutes(b, a))
    expect(travelMinutes(a, b) % 5).toBe(0)
    expect(distanceKm(a, b)).toBeGreaterThan(0)
  })
})

describe('evaluateDay', () => {
  const cleaner = { home: { x: 0, y: 0 }, workdayStart: 420, workdayEnd: 1020, maxWorkMinutes: 480 }

  it('laskee siirtymät kotoa kotiin', () => {
    const ev = evaluateDay(cleaner, [{ location: { x: 10, y: 0 }, start: 540, end: 660 }])
    expect(ev.travelMinutes).toBe(100)
    expect(ev.visitMinutes).toBe(120)
    expect(ev.workMinutes).toBe(220)
    expect(ev.violations).toEqual([])
  })

  it('tyhjä päivä ei sisällä työaikaa', () => {
    expect(evaluateDay(cleaner, []).workMinutes).toBe(0)
  })

  it('sisäkkäinen käynti: pidempi käynti määrää vapautumisen ja päivän päättymisen', () => {
    const here = { x: 0, y: 0 }
    const ev = evaluateDay(cleaner, [
      { location: here, start: 540, end: 1020 }, // 09:00–17:00
      { location: here, start: 600, end: 630 }, // sisäkkäin, alkaa myöhemmin
    ])
    expect(ev.violations).toContain('käynnit menevät päällekkäin')
    // paluumatka alkaa vasta klo 17:00, joten työpäivä ylittyy (ei klo 10:30 + paluu)
    expect(ev.violations).toContain('työpäivä päättyy liian myöhään')
  })
})
