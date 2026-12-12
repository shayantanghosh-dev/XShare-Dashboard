import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './features.css'
import { AuthProvider } from './auth/AuthProvider.jsx'
import Root from './Root.jsx'
import './polish.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </StrictMode>,
)
