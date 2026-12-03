import { AINO_ID, DEMO_TUESDAY, createDemoState } from '../data/demoData'
import { assignVisit, cancelAbsence, markAbsent, markMessageSent, proposeReschedule } from '../domain/reassign'
import type { AppState, RescheduleOption } from '../domain/types'

/** Sovelluksen koko tila: domain-tila + käyttöliittymän valinnat. */
export interface StoreState {
  data: AppState
  /** Näytettävä päivä (YYYY-MM-DD). */
  selectedDate: string
  /** Viimeisimmän epäonnistuneen toiminnon virheilmoitus (ei tallenneta). */
  error: string | null
}

export type Action =
  | { type: 'markAbsent'; cleanerId: string; date: string; timestamp: string }
  | { type: 'cancelAbsence'; cleanerId: string; date: string; timestamp: string }
  | { type: 'assign'; visitId: string; cleanerId: string; timestamp: string }
  | { type: 'proposeReschedule'; visitId: string; options: RescheduleOption[]; timestamp: string }
  | { type: 'messageSent'; visitId: string; timestamp: string }
  | { type: 'selectDate'; date: string }
  | { type: 'clearError' }
  /** 'terve' = Aino terve (oletus), 'sairas' = Aino poissa ja hänen käyntinsä vaativat toimenpiteitä. */
  | { type: 'reset'; scenario?: 'terve' | 'sairas'; timestamp?: string }

export function createInitialState(): StoreState {
  return { data: createDemoState(), selectedDate: DEMO_TUESDAY, error: null }
}

/** Vaihtoehtoinen alkutilanne: Aino on poissa tiistaina ja hänen käyntinsä odottavat käsittelyä. */
export function createSickState(timestamp: string = '2026-12-08T06:30:00'): StoreState {
  const s = createInitialState()
  return { ...s, data: markAbsent(s.data, AINO_ID, DEMO_TUESDAY, timestamp) }
}

/**
 * Puhdas reducer. Domain-funktioiden heittämät virheet (esim. virheellinen
 * assignVisit) muutetaan `error`-kentäksi, jolloin muu tila säilyy ennallaan.
 */
export function appReducer(state: StoreState, action: Action): StoreState {
  try {
    switch (action.type) {
      case 'markAbsent':
        return {
          ...state,
          error: null,
          data: markAbsent(state.data, action.cleanerId, action.date, action.timestamp),
        }
      case 'cancelAbsence':
        return {
          ...state,
          error: null,
          data: cancelAbsence(state.data, action.cleanerId, action.date, action.timestamp),
        }
      case 'assign':
        return {
          ...state,
          error: null,
          data: assignVisit(state.data, action.visitId, action.cleanerId, action.timestamp),
        }
      case 'proposeReschedule':
        return {
          ...state,
          error: null,
          data: proposeReschedule(state.data, action.visitId, action.options, action.timestamp),
        }
      case 'messageSent':
        return { ...state, error: null, data: markMessageSent(state.data, action.visitId, action.timestamp) }
      case 'selectDate':
        return { ...state, error: null, selectedDate: action.date }
      case 'clearError':
        return { ...state, error: null }
      case 'reset':
        return action.scenario === 'sairas' ? createSickState(action.timestamp) : createInitialState()
    }
  } catch (e) {
    console.error(`Toiminto '${action.type}' epäonnistui:`, e)
    return { ...state, error: e instanceof Error ? e.message : String(e) }
  }
}
