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

## Deploying

The build is a static site that talks to Supabase from the browser, so it runs on Cloudflare Pages' free plan. Every push to `main` deploys it.

1. In the Cloudflare dashboard, open Workers & Pages, choose Create, then Pages, then Connect to Git, and pick this repository.
2. Set the build command to `pnpm build` and the output folder to `dist`.
3. Add these environment variables:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | the same as in `.env.local` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | the same as in `.env.local` |
   | `NODE_VERSION` | `24` |
   | `PNPM_VERSION` | `12.9.1` |

   Vite puts the `VITE_` values into the build, so a change to them needs a new deploy. Without them the build still succeeds but only shows "Supabase is not configured". Never add the secret key.
4. In Supabase, under Authentication, open the URL configuration. Set the site URL to the site's address (for example `https://friendquiz.pages.dev`) and add it to the redirect URLs, next to `http://localhost:5173`. Google needs no change: it sends people back to Supabase, not to the app.
5. Open the site, sign in, and reload a deep link such as `/quizzes`. Pages serves `index.html` for every path because the build has no `404.html`.

Supabase pauses a free project after about a week without activity. When the site can't reach it, restore the project in the Supabase dashboard.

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
