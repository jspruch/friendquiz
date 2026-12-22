import type { QueryClient } from '@tanstack/react-query'
import {
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router'
import type { AuthState } from '@/auth/auth-context'
import { LoginPage } from '@/auth/LoginPage'
import { ScreenCodeRoute, ScreenRoute } from '@/game/audience/screen-routes'
import { profileQuery } from '@/profile/profile'
import {
  HostRoute,
  LoadError,
  OnboardingRoute,
  PlayRoute,
  QuizEditorRoute,
  QuizzesRoute,
  RoutePending,
} from '@/route-components'

type RouterContext = { auth: AuthState; queryClient: QueryClient }

async function destination(context: RouterContext) {
  if (context.auth.status !== 'signed-in') return '/login' as const
  const profile = await context.queryClient.ensureQueryData(
    profileQuery(context.auth.user.id),
  )
  return profile ? ('/quizzes' as const) : ('/onboarding' as const)
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  pendingMs: 0,
  pendingMinMs: 0,
  beforeLoad: async ({ context }) => {
    throw redirect({ to: await destination(context), replace: true })
  },
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: async ({ context }) => {
    if (context.auth.status === 'signed-in') {
      throw redirect({ to: await destination(context), replace: true })
    }
  },
  component: LoginPage,
})

const signedInRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'signed-in',
  beforeLoad: ({ context }) => {
    if (context.auth.status !== 'signed-in') {
      throw redirect({ to: '/login', replace: true })
    }
    return { user: context.auth.user }
  },
})

const onboardingRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: '/onboarding',
  beforeLoad: async ({ context }) => {
    const profile = await context.queryClient.ensureQueryData(
      profileQuery(context.user.id),
    )
    if (profile) throw redirect({ to: '/quizzes', replace: true })
  },
  component: OnboardingRoute,
})

const withProfileRoute = createRoute({
  getParentRoute: () => signedInRoute,
  id: 'with-profile',
  pendingMs: 0,
  pendingMinMs: 0,
  beforeLoad: async ({ context }) => {
    const profile = await context.queryClient.ensureQueryData(
      profileQuery(context.user.id),
    )
    if (!profile) throw redirect({ to: '/onboarding', replace: true })
  },
})

const quizzesRoute = createRoute({
  getParentRoute: () => withProfileRoute,
  path: '/quizzes',
  component: QuizzesRoute,
})

const quizEditorRoute = createRoute({
  getParentRoute: () => withProfileRoute,
  path: '/quizzes/$quizId/edit',
  validateSearch: (search: Record<string, unknown>): { c?: number | 'tb'; q?: number } => {
    const value = search.c
    const question = search.q
    const open =
      typeof question === 'number' && Number.isInteger(question) && question >= 1 && question <= 5
        ? { q: question }
        : {}
    if (value === 'tb') return { c: 'tb' }
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 9) {
      return { c: value, ...open }
    }
    return {}
  },
  component: QuizEditorRoute,
})

const playRoute = createRoute({
  getParentRoute: () => withProfileRoute,
  path: '/quizzes/$quizId/play',
  component: PlayRoute,
})

const hostRoute = createRoute({
  getParentRoute: () => withProfileRoute,
  path: '/host/$sessionId',
  component: HostRoute,
})

const screenCodeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/screen',
  component: ScreenCodeRoute,
})

const screenRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/screen/$code',
  component: ScreenRoute,
})

const notFoundRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '$',
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true })
  },
})

export const previewRoutes = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => rootRoute,
        path: '/podglad-slajdow',
        component: lazyRouteComponent(async () => {
          const { SlidesPreviewPage } = await import('@/game/preview/SlidesPreviewPage')
          return { default: SlidesPreviewPage }
        }),
      }),
    ]
  : []

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  signedInRoute.addChildren([
    onboardingRoute,
    withProfileRoute.addChildren([quizzesRoute, quizEditorRoute, playRoute, hostRoute]),
  ]),
  screenCodeRoute,
  screenRoute,
  ...previewRoutes,
  notFoundRoute,
])

export function createAppRouter({
  auth,
  queryClient,
  history,
}: {
  auth: AuthState
  queryClient: QueryClient
  history?: RouterHistory
}) {
  return createRouter({
    routeTree,
    history,
    context: { auth, queryClient },
    defaultPendingComponent: RoutePending,
    defaultErrorComponent: LoadError,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
