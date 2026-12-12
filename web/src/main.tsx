import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './core/theme/tokens.css'
import './core/theme/base.css'
import { App } from './app/App'

const root = document.getElementById('root')
if (!root) throw new Error('#root missing in index.html')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
