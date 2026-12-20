# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Friendquiz is a pub-quiz style web app for hosting quizzes for friends. It is a client-only React SPA (Vite, TypeScript, React Router) that talks directly to Supabase. There is no backend of our own.

Current state: a scaffold. Google sign-in works and `/host` is a protected placeholder page. There is no quiz logic, database schema or styling yet.

## Commands

Use pnpm.

```sh
pnpm dev                              # dev server on http://localhost:5173
pnpm lint                             # Oxlint
pnpm test                             # all tests, single run
pnpm vitest run src/App.test.tsx      # one file
pnpm vitest run -t 'part of the name' # one test by name
pnpm build                            # type-check (tsc -b), then build to dist
```

`pnpm test` and `pnpm lint` do not type-check. Use `pnpm build`, or `pnpm tsc -b` for types only.

## Commits

Follow [Conventional Commits](https://www.conventionalcommits.org): `<type>(<optional scope>): <summary>`, for example `feat(auth): add Google sign-in`.

## Environment

The app needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. `README.md` covers the Supabase and Google OAuth setup. Everything prefixed with `VITE_` ships to the browser, so the Supabase secret key must never go there.

Vite inlines these values at build time. A build without them succeeds, but the result only shows the "Supabase is not configured" message.

Tests need no env vars or Supabase project.

## Architecture

**Startup.** `src/lib/supabase.ts` creates the client when it is imported, and `createClient` throws without a URL. So `src/main.tsx` checks the env vars first and only then loads `App` and `AuthProvider` with dynamic `import()`. Don't turn those into static imports, and don't import anything that reaches `lib/supabase` from `main.tsx`.

**Auth.** `AuthProvider` is the only place that subscribes to `onAuthStateChange`. It exposes an `AuthState` union (`loading`, `signed-out`, `signed-in` with `user`) through `useAuth()`. Components read auth from that hook, not from `supabase.auth`. Sign-in and sign-out only call Supabase; the UI updates through the subscription. The context and hook live in `auth-context.ts`, apart from the provider, because of the `react/only-export-components` lint rule.

**Routing.** Routes are declared in `src/App.tsx`. Protected routes go inside the `<Route element={<RequireAuth />}>` layout route, which sends signed-out visitors to `/`. This guard is UI only: any data added later has to be protected by Postgres row level security, since the browser queries Supabase directly.

**Tests.** They render `<App />` in a `MemoryRouter` inside the real `AuthProvider`, and mock only `./lib/supabase`. The `renderApp(path, session)` helper in `src/App.test.tsx` sets the starting route and session. Jest-dom is not installed, so assertions use plain matchers such as `toBeTruthy()`.
