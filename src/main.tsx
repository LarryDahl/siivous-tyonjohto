import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AppStateProvider } from './state'
import { App } from './ui/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppStateProvider>
      <App />
    </AppStateProvider>
  </StrictMode>,
)
