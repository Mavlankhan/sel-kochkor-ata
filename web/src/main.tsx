import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts ship with the site (no network), Latin + Cyrillic only.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/cyrillic-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/cyrillic-600.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/inter/cyrillic-800.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/cyrillic-500.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import '@fontsource/ibm-plex-mono/cyrillic-600.css'
import './core/theme/tokens.css'
import './core/theme/base.css'
import { App } from './app/App'

// the site (not the print views) is dark from the first paint: no white flash while loading
if (!new URLSearchParams(window.location.search).get('view')) document.documentElement.classList.add('site')

const root = document.getElementById('root')
if (!root) throw new Error('#root missing in index.html')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
