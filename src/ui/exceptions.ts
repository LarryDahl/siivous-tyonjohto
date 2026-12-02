import type { RejectedCandidate } from '../domain/scoring'
import type { AppState, LogEvent, Visit } from '../domain/types'

/** Nimien genetiivit demosiivoojille; muille lisätään pelkkä "n". */
const GENITIVE: Record<string, string> = {
  Aino: 'Ainon',
  Mikko: 'Mikon',
  Sari: 'Sarin',
  Jukka: 'Jukan',
  Liisa: 'Liisan',
  Petri: 'Petrin',
  Hanna: 'Hannan',
  Tuomas: 'Tuomaan',
  Elina: 'Elinan',
  Kalle: 'Kallen',
}
const genitive = (name: string) => GENITIVE[name] ?? `${name}n`

/** Käsittelemättömät käynnit annetulle päivälle aikajärjestyksessä. */
export function openVisits(data: AppState, date: string): Visit[] {
  return data.visits
    .filter((v) => v.date === date && v.status === 'vaatii_toimenpiteitä')
    .sort((a, b) => a.start - b.start)
}

export interface ExceptionSummary {
  /** Vielä käsittelemättömät. */
  open: number
  /** Korvaajalle asetetut (poikkeuksena käsitellyt). */
  assigned: number
  /** Siirtoehdotuksiksi muutetut. */
  proposed: number
  total: number
  absentNames: string[]
}

/** Päivän poikkeuskäyntien tilanne: avoimet ja jo käsitellyt. */
export function exceptionSummary(data: AppState, date: string): ExceptionSummary {
  const dayVisits = data.visits.filter((v) => v.date === date)
  const assignedIds = new Set(
    data.log.filter((e) => e.type === 'korvaaja_asetettu' && e.date === date && e.visitId).map((e) => e.visitId),
  )
  const open = dayVisits.filter((v) => v.status === 'vaatii_toimenpiteitä').length
  const proposed = dayVisits.filter((v) => v.status === 'siirto_ehdotettu').length
  const assigned = dayVisits.filter(
    (v) => v.status === 'suunniteltu' && v.cleanerId !== null && assignedIds.has(v.id),
  ).length
  const absentNames = data.absences
    .filter((a) => a.date === date)
    .map((a) => data.cleaners.find((c) => c.id === a.cleanerId)?.name)
    .filter((n): n is string => n !== undefined)
  return { open, assigned, proposed, total: open + assigned + proposed, absentNames }
}

/** "Ainon poissaolo: 5 käyntiä vaatii toimenpiteitä" */
export function alertText(s: ExceptionSummary): string {
  const who = s.absentNames.length > 0 ? `${s.absentNames.map(genitive).join(' ja ')} poissaolo` : 'Poikkeus'
  return `${who}: ${s.open} ${s.open === 1 ? 'käynti' : 'käyntiä'} vaatii toimenpiteitä`
}

/** "Kaikki 5 käyntiä käsitelty: 4 korvaajalle, 1 siirtoehdotus." */
export function summaryText(s: ExceptionSummary): string {
  const proposals = s.proposed === 1 ? '1 siirtoehdotus' : `${s.proposed} siirtoehdotusta`
  return `Kaikki ${s.total} ${s.total === 1 ? 'käynti' : 'käyntiä'} käsitelty: ${s.assigned} korvaajalle, ${proposals}.`
}

export type RejectionCategory = 'poissa' | 'lemmikki' | 'aikataulu' | 'tyoaika' | 'muu'

export const CATEGORY_LABEL: Record<RejectionCategory, string> = {
  poissa: 'siivooja poissa',
  lemmikki: 'siivooja ei siedä lemmikkejä',
  aikataulu: 'käynti ei mahdu aikatauluun',
  tyoaika: 'päivän työaika ylittyisi',
  muu: 'muu syy',
}

export function categorize(reason: string): RejectionCategory {
  if (reason.startsWith('poissa')) return 'poissa'
  if (reason.includes('lemmikki')) return 'lemmikki'
  if (reason.startsWith('käynti ei mahdu')) return 'aikataulu'
  if (reason.includes('työaika')) return 'tyoaika'
  return 'muu'
}

export function mostCommonRejection(
  rejected: RejectedCandidate[],
): { category: RejectionCategory; label: string; count: number; total: number } | null {
  if (rejected.length === 0) return null
  const counts = new Map<RejectionCategory, number>()
  for (const r of rejected) {
    const c = categorize(r.reason)
    counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  const [category, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  return { category, label: CATEGORY_LABEL[category], count, total: rejected.length }
}

/** Selkeä selitys sille, miksi korvaajaa ei löydy. */
export function noCandidateMessage(rejected: RejectedCandidate[], hasPets: boolean): string {
  const top = mostCommonRejection(rejected)
  const blockedByTime = rejected.filter((r) => {
    const c = categorize(r.reason)
    return c === 'aikataulu' || c === 'tyoaika'
  }).length
  const parts = ['Kukaan ei voi ottaa tätä käyntiä.']
  if (hasPets) {
    parts.push(
      blockedByTime > 0
        ? `Asiakkaalla on lemmikki, joten vain lemmikkejä sietävät siivoojat kelpaavat – ja heistä kaikki työssä olevat (${blockedByTime}) ovat varattuja tähän aikaan.`
        : 'Asiakkaalla on lemmikki, eikä yksikään lemmikkejä sietävä siivooja ole käytettävissä.',
    )
  }
  if (top) parts.push(`Yleisin hylkäyssyy: ${top.label} (${top.count}/${top.total}).`)
  return parts.join(' ')
}

/** Päivän lokitapahtumat aikajärjestyksessä. */
export function eventsForDate(log: LogEvent[], date: string): LogEvent[] {
  return log
    .filter((e) => (e.date ?? e.timestamp.slice(0, 10)) === date)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
}
