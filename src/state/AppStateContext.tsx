import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { AINO_ID } from '../data/demoData'
import type { RescheduleOption } from '../domain/types'
import { appReducer, type StoreState } from './reducer'
import { loadState, saveState } from './storage'

export interface AppActions {
  markAbsent: (cleanerId: string, date: string) => void
  /** Merkitsee Ainon poissaolevaksi valittuna päivänä. */
  markAinoAbsent: () => void
  assign: (visitId: string, cleanerId: string) => void
  proposeReschedule: (visitId: string, options: RescheduleOption[]) => void
  markMessageSent: (visitId: string) => void
  selectDate: (date: string) => void
  clearError: () => void
  resetDemo: () => void
}

interface ContextValue {
  state: StoreState
  actions: AppActions
}

const AppStateContext = createContext<ContextValue | null>(null)

const now = () => new Date().toISOString()

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, () => loadState())

  // Tallennus jokaisen muutoksen jälkeen.
  useEffect(() => {
    saveState(state)
  }, [state])

  const value = useMemo<ContextValue>(() => {
    const actions: AppActions = {
      markAbsent: (cleanerId, date) => dispatch({ type: 'markAbsent', cleanerId, date, timestamp: now() }),
      markAinoAbsent: () =>
        dispatch({ type: 'markAbsent', cleanerId: AINO_ID, date: state.selectedDate, timestamp: now() }),
      assign: (visitId, cleanerId) => dispatch({ type: 'assign', visitId, cleanerId, timestamp: now() }),
      proposeReschedule: (visitId, options) =>
        dispatch({ type: 'proposeReschedule', visitId, options, timestamp: now() }),
      markMessageSent: (visitId) => dispatch({ type: 'messageSent', visitId, timestamp: now() }),
      selectDate: (date) => dispatch({ type: 'selectDate', date }),
      clearError: () => dispatch({ type: 'clearError' }),
      resetDemo: () => dispatch({ type: 'reset' }),
    }
    return { state, actions }
  }, [state])

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

function useContextValue(): ContextValue {
  const ctx = useContext(AppStateContext)
  if (!ctx) throw new Error('AppStateProvider puuttuu')
  return ctx
}

export const useAppState = (): StoreState => useContextValue().state
export const useAppActions = (): AppActions => useContextValue().actions
