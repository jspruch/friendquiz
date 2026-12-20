import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useAuth } from '@/auth/auth-context'
import { OnboardingPage } from '@/auth/OnboardingPage'
import { signOut } from '@/auth/sign-out'
import { Button } from '@/components/ui/button'
import {
  googleName,
  profileQuery,
  saveProfile,
  suggestedDisplayName,
} from '@/profile/profile'
import { QuizzesPage } from '@/quizzes/QuizzesPage'

export function OnboardingRoute() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  if (auth.status !== 'signed-in') return null
  const { user } = auth

  async function submit(displayName: string) {
    const saved = await saveProfile(user.id, displayName)
    queryClient.setQueryData(profileQuery(user.id).queryKey, saved)
    await navigate({ to: '/quizzes', replace: true })
  }

  return (
    <OnboardingPage
      key={user.id}
      googleName={googleName(user)}
      email={user.email ?? ''}
      suggestedName={suggestedDisplayName(user)}
      onSubmit={submit}
      onSwitchAccount={signOut}
    />
  )
}

export function QuizzesRoute() {
  const auth = useAuth()
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const { data: profile } = useQuery({
    ...profileQuery(userId),
    enabled: userId !== '',
  })
  if (auth.status !== 'signed-in' || !profile) return null
  return (
    <QuizzesPage
      displayName={profile.display_name}
      email={auth.user.email ?? ''}
      onSignOut={signOut}
    />
  )
}

export function Pending() {
  return <p>Ładowanie…</p>
}

export function LoadError() {
  const router = useRouter()
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <p className="m-0">Nie udało się wczytać danych.</p>
      <Button type="button" onClick={() => router.invalidate()}>
        Spróbuj ponownie
      </Button>
    </div>
  )
}
