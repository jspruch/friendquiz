import { useCallback, useEffect, useMemo, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, type RouterHistory } from '@tanstack/react-router'
import { useAuth, type AuthState } from '@/auth/auth-context'
import { SignInErrorContext } from '@/auth/sign-in-error-context'
import { createAppRouter } from '@/router'
import { PendingFor } from '@/route-components'

function AppRoutes({
  auth,
  queryClient,
  history,
}: {
  auth: AuthState
  queryClient: QueryClient
  history?: RouterHistory
}) {
  const [router] = useState(() => createAppRouter({ auth, queryClient, history }))
  const userId = auth.status === 'signed-in' ? auth.user.id : null

  useEffect(() => {
    if (userId === null) queryClient.clear()
    void router.invalidate()
  }, [router, queryClient, userId])

  return <RouterProvider router={router} context={{ auth, queryClient }} />
}

export function App({
  history,
  signInFailed = false,
}: {
  history?: RouterHistory
  signInFailed?: boolean
}) {
  const auth = useAuth()
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  const [failed, setFailed] = useState(signInFailed)
  const signedIn = auth.status === 'signed-in'
  const dismiss = useCallback(() => setFailed(false), [])
  const signInError = useMemo(() => ({ failed, dismiss }), [failed, dismiss])

  if (signedIn && failed) setFailed(false)

  if (auth.status === 'loading') {
    return <PendingFor pathname={(history ?? window).location.pathname} />
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SignInErrorContext.Provider value={signInError}>
        <AppRoutes auth={auth} queryClient={queryClient} history={history} />
      </SignInErrorContext.Provider>
    </QueryClientProvider>
  )
}
