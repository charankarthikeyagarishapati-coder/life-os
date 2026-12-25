import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthSyncProvider } from './context/AuthSyncContext.tsx'
import { VisualsProvider } from './context/VisualsContext.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VisualsProvider>
      <AuthSyncProvider>
        <App />
      </AuthSyncProvider>
    </VisualsProvider>
  </StrictMode>,
)
