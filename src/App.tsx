import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, type RouterHistory } from '@tanstack/react-router'
import { useAuth, type AuthState } from '@/auth/auth-context'
import { createAppRouter } from '@/router'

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

export function App({ history }: { history?: RouterHistory }) {
  const auth = useAuth()
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )

  if (auth.status === 'loading') return <p>Ładowanie…</p>

  return (
    <QueryClientProvider client={queryClient}>
      <AppRoutes auth={auth} queryClient={queryClient} history={history} />
    </QueryClientProvider>
  )
}
