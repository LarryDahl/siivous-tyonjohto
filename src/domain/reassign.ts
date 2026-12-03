import { formatDuration } from './duration'
import { buildPlanningIndex, rankReplacements, type CandidateResult } from './scoring'
import type {
  AppState,
  Customer,
  LogEvent,
  LogEventType,
  RescheduleOption,
  Visit,
} from './types'

// ---------------------------------------------------------------------------
// Apufunktiot
// ---------------------------------------------------------------------------

const WEEKDAYS_FI = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la']

function parseDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}
/** "ti 8.12." */
export function formatDateFi(date: string): string {
  const d = parseDate(date)
  return `${WEEKDAYS_FI[d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`
}
/** "ti 8.12.2026" */
export function formatDateFiYear(date: string): string {
  return `${formatDateFi(date)}${date.slice(0, 4)}`
}
/** "12:30" */
export function formatTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
/** Seuraavat n arkipäivää annetun päivän jälkeen. */
function nextWeekdays(date: string, n: number): string[] {
  const out: string[] = []
  const d = parseDate(date)
  while (out.length < n) {
    d.setUTCDate(d.getUTCDate() + 1)
    const wd = d.getUTCDay()
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10))
  }
  return out
}

function nowIso(): string {
  return new Date().toISOString()
}

function getVisit(state: AppState, visitId: string): Visit {
  const visit = state.visits.find((v) => v.id === visitId)
  if (!visit) throw new Error(`Tuntematon käynti: ${visitId}`)
  return visit
}
function getCustomer(state: AppState, customerId: string): Customer {
  const c = state.customers.find((x) => x.id === customerId)
  if (!c) throw new Error(`Tuntematon asiakas: ${customerId}`)
  return c
}
function withLog(
  state: AppState,
  type: LogEventType,
  description: string,
  timestamp: string,
  extra: { date?: string; visitId?: string } = {},
): LogEvent[] {
  return [...state.log, { timestamp, type, description, ...extra }]
}
function withoutProposals(v: Visit): Visit {
  const copy = { ...v }
  delete copy.proposals
  return copy
}
/** Onko asiakkaalla jo toinen käynti päällekkäin annetun ajan kanssa? */
function customerBusy(state: AppState, visit: Visit, date: string, start: number, end: number): boolean {
  return state.visits.some(
    (v) => v.id !== visit.id && v.customerId === visit.customerId && v.date === date && v.start < end && start < v.end,
  )
}
function replaceVisit(state: AppState, updated: Visit): Visit[] {
  return state.visits.map((v) => (v.id === updated.id ? updated : v))
}

// ---------------------------------------------------------------------------
// 1. Poissaolo
// ---------------------------------------------------------------------------

/**
 * Merkitsee siivoojan poissaolevaksi annetulle päivälle ja irrottaa hänen
 * kyseisen päivän (ei valmiit) käyntinsä: cleanerId = null, status
 * 'vaatii_toimenpiteitä'. Palauttaa uuden tilan.
 */
export function markAbsent(
  state: AppState,
  cleanerId: string,
  date: string,
  timestamp: string = nowIso(),
): AppState {
  const cleaner = state.cleaners.find((c) => c.id === cleanerId)
  if (!cleaner) throw new Error(`Tuntematon siivooja: ${cleanerId}`)

  const alreadyAbsent = state.absences.some((a) => a.cleanerId === cleanerId && a.date === date)
  let released = 0
  const visits = state.visits.map((v) => {
    if (v.cleanerId !== cleanerId || v.date !== date || v.status === 'valmis') return v
    released++
    return {
      ...withoutProposals(v),
      cleanerId: null,
      status: 'vaatii_toimenpiteitä' as const,
      releasedFrom: [...new Set([...(v.releasedFrom ?? []), cleanerId])],
    }
  })

  return {
    ...state,
    absences: alreadyAbsent ? state.absences : [...state.absences, { cleanerId, date }],
    visits,
    log: withLog(
      state,
      'sairastuminen',
      `${cleaner.name} poissa ${formatDateFiYear(date)}: ${released} käyntiä vaatii toimenpiteitä.`,
      timestamp,
      { date },
    ),
  }
}

/**
 * Perii poissaolon annetulta päivältä. Käsittelemättömät käynnit (status
 * 'vaatii_toimenpiteitä'), jotka irrotettiin tältä siivoojalta, palautuvat
 * hänelle. Jo käsitellyt käynnit (korvaaja asetettu tai siirtoehdotus) säilyvät.
 */
export function cancelAbsence(
  state: AppState,
  cleanerId: string,
  date: string,
  timestamp: string = nowIso(),
): AppState {
  const cleaner = state.cleaners.find((c) => c.id === cleanerId)
  if (!cleaner) throw new Error(`Tuntematon siivooja: ${cleanerId}`)
  if (!state.absences.some((a) => a.cleanerId === cleanerId && a.date === date)) {
    throw new Error(`${cleaner.name} ei ole merkitty poissaolevaksi tälle päivälle.`)
  }
  let restored = 0
  let kept = 0
  const visits = state.visits.map((v) => {
    if (v.date !== date || !v.releasedFrom?.includes(cleanerId)) return v
    const { releasedFrom, ...rest } = v
    if (v.cleanerId === null && v.status === 'vaatii_toimenpiteitä') {
      restored++
      return { ...withoutProposals(rest as Visit), cleanerId, status: 'suunniteltu' as const }
    }
    // Jo käsitelty (korvaaja asetettu tai siirtoehdotus): käynti jää paikalleen, vanha linkki siivotaan pois.
    kept++
    const others = releasedFrom.filter((id) => id !== cleanerId)
    return others.length > 0 ? { ...rest, releasedFrom: others } : rest
  })
  return {
    ...state,
    absences: state.absences.filter((a) => !(a.cleanerId === cleanerId && a.date === date)),
    visits,
    log: withLog(
      state,
      'poissaolo_peruttu',
      `${cleaner.name}: poissaolo ${formatDateFiYear(date)} peruttu, ${restored} käyntiä palautui${kept > 0 ? `, ${kept} jo käsiteltyä käyntiä jäi nykyiselle tilalleen` : ''}.`,
      timestamp,
      { date },
    ),
  }
}

// ---------------------------------------------------------------------------
// 2. Ehdotukset
// ---------------------------------------------------------------------------

/** Pisteytetyt korvaajaehdokkaat käynnille nykyisestä tilasta. */
export function suggestForVisit(state: AppState, visitId: string): CandidateResult {
  return rankReplacements(getVisit(state, visitId), state)
}

// ---------------------------------------------------------------------------
// 3. Siivoojan asettaminen
// ---------------------------------------------------------------------------

/**
 * Asettaa siivoojan käynnille. Validoi ehdottomat rajoitteet nykyistä tilaa
 * vasten ja heittää virheen (suomenkielinen syy), jos pyyntö on virheellinen.
 */
export function assignVisit(
  state: AppState,
  visitId: string,
  cleanerId: string,
  timestamp: string = nowIso(),
): AppState {
  const visit = getVisit(state, visitId)
  const cleaner = state.cleaners.find((c) => c.id === cleanerId)
  if (!cleaner) throw new Error(`Tuntematon siivooja: ${cleanerId}`)
  if (visit.status === 'valmis') throw new Error('Valmista käyntiä ei voi siirtää toiselle siivoojalle.')
  if (visit.cleanerId === cleanerId) throw new Error(`${cleaner.name} on jo määrätty tälle käynnille.`)

  const result = rankReplacements(visit, state)
  if (!result.candidates.some((c) => c.cleanerId === cleanerId)) {
    const reason = result.rejected.find((r) => r.cleanerId === cleanerId)?.reason ?? 'ei kelpaa ehdokkaaksi'
    throw new Error(`${cleaner.name} ei voi ottaa käyntiä: ${reason}`)
  }

  const updated: Visit = { ...withoutProposals(visit), cleanerId, status: 'suunniteltu' }
  const customer = getCustomer(state, visit.customerId)
  return {
    ...state,
    visits: replaceVisit(state, updated),
    log: withLog(
      state,
      'korvaaja_asetettu',
      `${customer.name}, ${formatDateFi(visit.date)} klo ${formatTime(visit.start)}: siivoojaksi ${cleaner.name}.`,
      timestamp,
      { date: visit.date, visitId: visit.id },
    ),
  }
}

// ---------------------------------------------------------------------------
// 4. Vaihtoehtoiset ajat
// ---------------------------------------------------------------------------

/**
 * Jos käynnille ei ole ehdokkaita, etsii kaksi vaihtoehtoista aikaa
 * seuraavilta 1–3 arkipäivältä (sama kesto). Suosii samaa kellonaikaa,
 * tuttua siivoojaa ja aikaisempaa päivää. Jos ehdokkaita on, palauttaa tyhjän.
 */
export function suggestAlternativeTimes(
  state: AppState,
  visitId: string,
  /** Jos annettu, ehdotukset rajataan näihin päiviin (esim. käyttöliittymän näyttämä viikko). */
  allowedDates?: readonly string[],
): RescheduleOption[] {
  const visit = getVisit(state, visitId)
  // Rakenteet kerran: haku kutsuu rankReplacementsia satoja kertoja samalla tilalla.
  const index = buildPlanningIndex(state)
  if (rankReplacements(visit, state, index).candidates.length > 0) return []

  const duration = visit.end - visit.start
  interface Scored extends RescheduleOption {
    combined: number
  }
  const best = new Map<string, Scored>() // päivä|siivooja → paras aika

  nextWeekdays(visit.date, 3).forEach((date, dayIndex) => {
    if (allowedDates && !allowedDates.includes(date)) return
    const starts = new Set<number>([visit.start])
    for (let s = 7 * 60; s + duration <= 17 * 60; s += 15) starts.add(s)
    for (const start of starts) {
      if (customerBusy(state, visit, date, start, start + duration)) continue
      const virtual: Visit = { ...visit, date, start, end: start + duration, cleanerId: null }
      const shift = start - visit.start
      for (const c of rankReplacements(virtual, state, index).candidates) {
        const combined = c.score + 30 - Math.min(30, Math.abs(shift) / 6) - dayIndex * 5
        const key = `${date}|${c.cleanerId}`
        const prev = best.get(key)
        if (prev && prev.combined >= combined) continue
        best.set(key, {
          date,
          start,
          end: start + duration,
          cleanerId: c.cleanerId,
          cleanerName: c.cleanerName,
          score: c.score,
          reasons: [
            shift === 0 ? 'sama kellonaika' : `kellonaika ${shift > 0 ? '+' : '−'}${Math.abs(shift)} min`,
            ...c.reasons,
          ],
          combined,
        })
      }
    }
  })

  const sorted = [...best.values()].sort(
    (a, b) =>
      b.combined - a.combined ||
      a.date.localeCompare(b.date) ||
      a.start - b.start ||
      a.cleanerId.localeCompare(b.cleanerId),
  )
  const first = sorted[0]
  if (!first) return []
  const second =
    sorted.find((o) => o.date !== first.date) ?? sorted.find((o) => o !== first && o.start !== first.start)
  return [first, second]
    .filter((o): o is Scored => o !== undefined)
    .map((o) => ({
      date: o.date,
      start: o.start,
      end: o.end,
      cleanerId: o.cleanerId,
      cleanerName: o.cleanerName,
      score: o.score,
      reasons: o.reasons,
    }))
}

// ---------------------------------------------------------------------------
// 5. Siirtoehdotus
// ---------------------------------------------------------------------------

/**
 * Asettaa käynnin tilaan 'siirto_ehdotettu' ja tallentaa ehdotetut ajat ja
 * siivoojat (yksi tai kaksi vaihtoehtoa). Jokainen vaihtoehto validoidaan.
 */
export function proposeReschedule(
  state: AppState,
  visitId: string,
  option: RescheduleOption | RescheduleOption[],
  timestamp: string = nowIso(),
): AppState {
  const visit = getVisit(state, visitId)
  if (visit.status === 'valmis') throw new Error('Valmiille käynnille ei voi ehdottaa siirtoa.')
  if (visit.cleanerId !== null) {
    throw new Error('Siirtoa voi ehdottaa vain käynnille, jolla ei ole tekijää.')
  }
  const options = Array.isArray(option) ? option : [option]
  if (options.length === 0) throw new Error('Siirtoehdotuksessa on oltava vähintään yksi vaihtoehto.')
  for (const o of options) {
    if (customerBusy(state, visit, o.date, o.start, o.end)) {
      throw new Error(`Ehdotus ei kelpaa: asiakkaalla on jo käynti ${formatDateFi(o.date)} klo ${formatTime(o.start)}`)
    }
    const virtual: Visit = { ...visit, date: o.date, start: o.start, end: o.end, cleanerId: null }
    const ok = rankReplacements(virtual, state).candidates.some((c) => c.cleanerId === o.cleanerId)
    if (!ok) throw new Error(`Ehdotus ei kelpaa: ${o.cleanerName} ${formatDateFi(o.date)} klo ${formatTime(o.start)}`)
  }
  const updated: Visit = { ...visit, cleanerId: null, status: 'siirto_ehdotettu', proposals: options }
  const customer = getCustomer(state, visit.customerId)
  const list = options.map((o) => `${formatDateFi(o.date)} klo ${formatTime(o.start)} (${o.cleanerName})`).join(' tai ')
  return {
    ...state,
    visits: replaceVisit(state, updated),
    log: withLog(
      state,
      'siirto_ehdotettu',
      `${customer.name}, ${formatDateFi(visit.date)} klo ${formatTime(visit.start)}: ehdotetaan siirtoa ${list}.`,
      timestamp,
      { date: visit.date, visitId: visit.id },
    ),
  }
}

// ---------------------------------------------------------------------------
// Viestin merkitseminen lähetetyksi (ei lähetä mitään oikeasti)
// ---------------------------------------------------------------------------

/** Kirjaa lokiin, että asiakasviesti on merkitty lähetetyksi. */
export function markMessageSent(state: AppState, visitId: string, timestamp: string = nowIso()): AppState {
  const visit = getVisit(state, visitId)
  const customer = getCustomer(state, visit.customerId)
  return {
    ...state,
    log: withLog(
      state,
      'viesti_lahetetty',
      `Viesti merkitty lähetetyksi: ${customer.name}, ${formatDateFi(visit.date)} klo ${formatTime(visit.start)}.`,
      timestamp,
      { date: visit.date, visitId: visit.id },
    ),
  }
}

// ---------------------------------------------------------------------------
// 6. Viestiluonnos
// ---------------------------------------------------------------------------

function keyNote(customer: Customer): string {
  const k = customer.keyAccess
  if (k === 'koodilukko') return ''
  if (k === 'asiakas_kotona') return ' Pyydämme sinua olemaan kotona käynnin aikana kuten aiemminkin.'
  return ' Avaimen luovutus hoidetaan meidän puolestamme, sinun ei tarvitse tehdä mitään.'
}

/**
 * Suomenkielinen viestiluonnos asiakkaalle:
 * (a) käynnille on asetettu uusi siivooja (status 'suunniteltu'),
 * (b) käynnille on ehdotettu siirtoa (status 'siirto_ehdotettu').
 */
export function customerMessageDraft(state: AppState, visitId: string): string {
  const visit = getVisit(state, visitId)
  const customer = getCustomer(state, visit.customerId)
  const first = customer.name.split(' ')[0]

  if (visit.status === 'suunniteltu' && visit.cleanerId) {
    const cleaner = state.cleaners.find((c) => c.id === visit.cleanerId)!
    return [
      `Hei ${first},`,
      '',
      `Siivouksesi ${formatDateFi(visit.date)} klo ${formatTime(visit.start)} toteutetaan sovitusti, mutta siivoojasi vaihtuu: luoksesi tulee ${cleaner.name}. Kellonaika pysyy ennallaan (${formatTime(visit.start)}–${formatTime(visit.end)}).${keyNote(customer)}`,
      '',
      'Pahoittelemme muutosta. Jos sinulla on kysyttävää, vastaa tähän viestiin.',
      '',
      'Ystävällisin terveisin',
      'Siivousliike',
    ].join('\n')
  }

  if (visit.status === 'siirto_ehdotettu' && visit.proposals && visit.proposals.length > 0) {
    const lines = visit.proposals.map(
      (o, i) =>
        `${i + 1}. ${formatDateFi(o.date)} klo ${formatTime(o.start)}–${formatTime(o.end)} (siivooja ${o.cleanerName}, kesto ${formatDuration(o.end - o.start)})`,
    )
    const intro =
      visit.proposals.length === 1 ? 'Ehdotamme seuraavaa uutta aikaa:' : 'Ehdotamme kahta vaihtoehtoista aikaa:'
    const ask =
      visit.proposals.length === 1
        ? 'Vahvistathan ajan vastaamalla tähän viestiin.'
        : 'Vahvistathan sinulle sopivan vaihtoehdon vastaamalla tähän viestiin (esimerkiksi "1" tai "2").'
    return [
      `Hei ${first},`,
      '',
      `Valitettavasti emme pysty toteuttamaan siivoustasi sovittuna aikana ${formatDateFi(visit.date)} klo ${formatTime(visit.start)}. Pahoittelemme aiheutunutta vaivaa.`,
      '',
      intro,
      ...lines,
      '',
      ask,
      '',
      'Ystävällisin terveisin',
      'Siivousliike',
    ].join('\n')
  }

  throw new Error('Käynnille ei ole viestiluonnosta: siivoojaa ei ole vaihdettu eikä siirtoa ehdotettu.')
}
