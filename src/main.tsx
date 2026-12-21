import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Alte Bild-Zwischenspeicher früherer Versionen entfernen (Bilder lädt jetzt der Browser selbst).
if ('caches' in window) void caches.delete('kartenbilder')
