# Friendquiz

A web app for hosting quizzes for friends. Vite, React, TypeScript and Supabase (auth and Postgres).

## Setup

1. Run `pnpm install`.
2. Create a project at [supabase.com](https://supabase.com/dashboard).
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key from the project's API settings. Never put the secret key here: everything prefixed with `VITE_` ends up in the browser.
4. In Google Cloud, create an OAuth client of type "Web application". Add `https://<project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI.
5. In Supabase, under Authentication, enable the Google provider with that client's ID and secret. In the URL configuration, set the site URL to `http://localhost:5173`.
6. In the Supabase SQL editor, run every file in `supabase/migrations/*.sql`, oldest first.
7. Run `pnpm dev`.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Starts the dev server |
| `pnpm test` | Runs the tests |
| `pnpm lint` | Runs Oxlint |
| `pnpm build` | Type-checks and builds to `dist` |
| `pnpm e2e` | Plays a whole quiz night in a browser against a fake Supabase |

## End-to-end test

`pnpm e2e` needs Google Chrome installed and nothing else: no `.env.local`, no Supabase project and no network. Playwright builds the app with made-up Supabase values into `e2e-dist`, serves it on port 4417, and the test answers every Supabase, Storage and Realtime call itself. It takes about five seconds. To check that it is stable, run `pnpm e2e --repeat-each=10`. After a failure, `pnpm exec playwright show-trace e2e-results/<test folder>/trace.zip` shows what happened.
