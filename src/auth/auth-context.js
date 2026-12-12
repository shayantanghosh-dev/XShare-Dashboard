import { createContext } from 'react'

// Auth context lives in its own file so the provider module only exports a
// component (keeps eslint react-refresh/only-export-components happy).
export const AuthContext = createContext(null)
