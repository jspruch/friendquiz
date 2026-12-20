import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = createRoot(document.getElementById('root')!)

const isConfigured =
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (isConfigured) {
  const [{ App }, { AuthProvider }] = await Promise.all([
    import('./App'),
    import('./auth/AuthProvider'),
  ])

  root.render(
    <StrictMode>
      <AuthProvider>
        <App />
      </AuthProvider>
    </StrictMode>,
  )
} else {
  root.render(
    <p>Supabase is not configured. Follow the setup steps in README.md.</p>,
  )
}
