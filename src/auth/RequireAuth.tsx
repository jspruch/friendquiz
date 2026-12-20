import { Navigate, Outlet } from 'react-router'
import { useAuth } from './auth-context'

export function RequireAuth() {
  const auth = useAuth()

  if (auth.status === 'loading') return <p>Loading…</p>
  if (auth.status === 'signed-out') return <Navigate to="/" replace />
  return <Outlet />
}
