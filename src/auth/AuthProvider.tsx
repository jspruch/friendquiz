import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { AuthContext, type AuthState } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuth(
        session
          ? { status: 'signed-in', user: session.user }
          : { status: 'signed-out' },
      )
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <AuthContext value={auth}>{children}</AuthContext>
}
