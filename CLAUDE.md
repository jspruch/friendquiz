# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Friendquiz is a pub-quiz style web app for hosting quizzes for friends. It is a client-only React SPA (Vite, TypeScript, TanStack Router, TanStack Query, Tailwind, shadcn/ui) that talks directly to Supabase. There is no backend of our own.

Current state: Google sign-in (PKCE), first-login onboarding (display name stored in `profiles`) and the quiz list at `/quizzes`: a person sees their own quizzes and can search, sort, create and delete them. `/quizzes/$quizId/edit` shows only a bar with the quiz name; the editor is build step 3. All UI copy is Polish.

**Quiz data.** Tables `quizzes`, `categories` and `questions`, the view `quiz_overview` (each quiz with its progress and whether it is finished) and the function `create_quiz(quiz_name)`, which creates a quiz with its 9 categories and 48 questions. The browser can't insert or delete categories or questions, only fill them in. The list reads `quiz_overview` through TanStack Query (`src/quizzes/quizzes.ts`); the editor route reads its quiz from `quiz_overview` by id (`quizQuery`, key `['quizzes', userId, quizId]`) and goes back to `/quizzes` when the result is `null`, which includes ids that are not uuids. Row level security keeps each admin to their own quizzes.

## Spec and designs

`docs/SPEC.md` is the source for what to build. It lists the "Where the design files are out of date" table: read it before using `docs/design`, which holds the approved wireframes (`*.dc.html`, with `canvas.json` listing the screens).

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

**Sign-in errors.** The Supabase client uses the PKCE flow. `signInWithOAuth` only navigates away and never returns an error, so a failed Google sign-in shows up as `error=…` in the address (query or hash) when the person returns. `main.tsx` reads it with `signInFailed` from `src/auth/sign-in-error.ts` before the dynamic imports, because supabase-js reads the address when its client is created. `App` takes the result as `signInFailed` and shares it with the login page through `SignInErrorContext`; it is cleared when the person tries again or signs in. `access_denied` (cancelled) is not a failure.

**Auth.** `AuthProvider` is the only place that subscribes to `onAuthStateChange`. It exposes an `AuthState` union (`loading`, `signed-out`, `signed-in` with `user`) through `useAuth()`. Components read auth from that hook, not from `supabase.auth`. Sign-in and sign-out only call Supabase; the UI updates through the subscription. The context and hook live in `auth-context.ts`, apart from the provider, because of the `react/only-export-components` lint rule.

**Routing.** Routes are declared in `src/router.tsx` (TanStack Router, code-based). `App` waits for auth to resolve, creates the router once, passes the current auth and the query client through `RouterProvider`'s `context`, and calls `router.invalidate()` when the user id changes. Guards live in `beforeLoad`: a pathless `signed-in` route redirects signed-out visitors to `/login`; `/onboarding` and the pathless `with-profile` route (holding `/quizzes` and `/quizzes/$quizId/edit`) load the profile with `ensureQueryData(profileQuery(user.id))` and redirect by whether it exists. Unknown paths go to `/`. If the profile lookup fails, the default error component (`LoadError` in `src/route-components.tsx`) offers a retry, disabled while it runs; it never sends the user to onboarding. The guards are UI only: data has to be protected by Postgres row level security, since the browser queries Supabase directly.

**Styling.** Tailwind 4 with shadcn/ui (radix, nova). Theme variables and the brand, category and team colours are in `src/index.css`. UI primitives are in `src/components/ui`; `AuthLayout` and `Logo` are shared. The `@` alias points to `src`.

**Database.** Migrations are in `supabase/migrations`. They are run by hand in the Supabase SQL editor. A migration that has been run must not be edited: add a new one instead. `20261220190000_create_profiles.sql` and `20261220210000_create_quizzes.sql` have been run.

**Tests.** They render `<App history={createMemoryHistory({ initialEntries: [path] })} />` inside the real `AuthProvider`, and mock only `./lib/supabase` (`auth` and `from`). The `renderApp(path, session, profile)` helper in `src/App.test.tsx` sets the starting route, session and stored profile, and returns a function that sends later auth events. The quiz page tests in `src/quizzes/QuizzesPage.test.tsx` also mock `rpc` and have their own `renderApp(path)`, which returns the history and a `send` function for auth events. Jest-dom is not installed, so assertions use plain matchers such as `toBeTruthy()`.
