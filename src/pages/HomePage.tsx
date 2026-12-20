import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { supabase } from '../lib/supabase'

export function HomePage() {
  const auth = useAuth()
  const [error, setError] = useState<string | null>(null)

  const signIn = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    setError(error?.message ?? null)
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    setError(error?.message ?? null)
  }

  return (
    <main>
      <h1>Friendquiz</h1>
      {auth.status === 'loading' && <p>Loading…</p>}
      {auth.status === 'signed-out' && (
        <button type="button" onClick={signIn}>
          Sign in with Google
        </button>
      )}
      {auth.status === 'signed-in' && (
        <>
          <p>Signed in as {auth.user.email}</p>
          <Link to="/host">Host a quiz</Link>
          <button type="button" onClick={signOut}>
            Sign out
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  )
}
