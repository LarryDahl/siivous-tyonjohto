import type { Customer, VisitStatus } from '../domain/types'

export const STATUS_LABEL: Record<VisitStatus, string> = {
  suunniteltu: 'Suunniteltu',
  vaatii_toimenpiteitä: 'Vaatii toimenpiteitä',
  siirto_ehdotettu: 'Siirto ehdotettu',
  valmis: 'Valmis',
}

/** Tailwind-luokat käynnin tilan mukaan (palkki ja merkki). */
export const STATUS_BAR_CLASS: Record<VisitStatus, string> = {
  suunniteltu: 'border-slate-300 bg-white text-slate-800 hover:border-slate-400',
  vaatii_toimenpiteitä: 'border-red-400 bg-red-50 text-red-950 hover:border-red-500',
  siirto_ehdotettu: 'border-amber-400 bg-amber-50 text-amber-950 hover:border-amber-500',
  valmis: 'border-slate-200 bg-slate-100 text-slate-500',
}

export const STATUS_BADGE_CLASS: Record<VisitStatus, string> = {
  suunniteltu: 'bg-slate-100 text-slate-700',
  vaatii_toimenpiteitä: 'bg-red-100 text-red-800',
  siirto_ehdotettu: 'bg-amber-100 text-amber-800',
  valmis: 'bg-slate-100 text-slate-500',
}

export function keyAccessLabel(
  access: Customer['keyAccess'],
  cleanerName: (id: string) => string,
): string {
  if (access === 'koodilukko') return 'Koodilukko'
  if (access === 'asiakas_kotona') return 'Asiakas kotona'
  if (access === 'toimisto') return 'Avain toimistolla'
  return `Avain siivoojalla: ${cleanerName(access.holderCleanerId)}`
}
