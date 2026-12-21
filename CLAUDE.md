# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Friendquiz is a pub-quiz style web app for hosting quizzes for friends. It is a client-only React SPA (Vite, TypeScript, TanStack Router, TanStack Query, Tailwind, shadcn/ui) that talks directly to Supabase. There is no backend of our own.

Current state: Google sign-in (PKCE), first-login onboarding (display name stored in `profiles`) and the quiz list at `/quizzes`: a person sees their own quizzes and can search, sort, create and delete them. `/quizzes/$quizId/edit` is the quiz editor (build step 3: text, answers, tie-breakers, question images and YouTube clips). All UI copy is Polish.

**Quiz data.** Tables `quizzes`, `categories` and `questions`, the view `quiz_overview` (each quiz with its progress and whether it is finished) and the function `create_quiz(quiz_name)`, which creates a quiz with its 9 categories and 48 questions. The browser can't insert or delete categories or questions, only fill them in. The list reads `quiz_overview` through TanStack Query (`src/quizzes/quizzes.ts`). Row level security keeps each admin to their own quizzes.

**Editor.** The editor route reads the quiz by id with `editorQuery(quizId)` (`src/editor/editor-data.ts`, key `['editor', quizId]`): three parallel reads of `quiz_overview`, `categories` and `questions`. It goes back to `/quizzes` when the result is `null`, which includes ids that are not uuids. The page is `src/quizzes/QuizEditorPage.tsx`; the components are in `src/editor`. The selected category is the `c` search parameter (`1`-`9` or `tb` for the tie-breakers; anything else opens category 1). Questions start collapsed except the first incomplete one, and `Edytuj` opens a row.

**Autosave.** Every field saves itself through `useAutosavedValue(key, cachedValue, save, options?)` (`src/editor/autosave.ts`; text fields use `useAutosavedText`): 800 ms after the last change, on blur and on unmount, and only the changed column is sent (`updateQuestion` with a `QuestionPatch`). The `SaveTrackerProvider` keeps one pending entry per key (`question:{id}:text`, `question:{id}:answer`, `category:{id}:name`, `quiz:{id}:name`), holding the latest value, its status and how to save it. A field writes its value to its entry and a field that mounts shows the entry's value instead of the cached one, so unsaved text survives unmounting. Saves of one key run one at a time with the newest value winning, a failed save keeps the value and reports `failed`, and the entry goes away when the save succeeded and nothing newer waits. Values are compared with `options.equals` (default: `Object.is`, or shallow equality for objects), so a value that is an object, such as the YouTube start and end, doesn't save again when the page passes an equal object. `useSaveTracker()` gives `state` (`saved`, `saving`, `failed`), `retry`, `flushAll`, `discard(prefix)` and `getState`, and the provider asks the browser for confirmation when the tab closes while something is unsaved. `flushAll` resolves even when a save fails, so the caller reads `getState()` afterwards. `discard(prefix)` drops every entry whose key starts with the prefix (after letting a running save finish) and resets mounted fields to the cached value. The editor page blocks navigation to another page, calls `flushAll` and only asks `window.confirm` when the state is `failed`. After each save the page cancels running editor fetches and writes the saved fields into the query cache, so progress and the start button refresh and a refetch can't overwrite what is being typed. The start button uses `is_finished` of the loaded quiz (`quiz_overview`), which the page re-reads with `loadFinished` after each successful save, clear and rename; the page never works out "finished" itself. The response to an older save of a question doesn't overwrite `is_complete`. `isBlank` (`src/editor/blank.ts`) decides whether text counts as empty, with the same characters as the database (space, tab, line breaks, U+00A0, U+3000, U+200B, U+FEFF). An empty quiz name is refused with `Wpisz nazwę quizu.` and counts as an unsaved (`failed`) change. The page invalidates the quiz list when it unmounts.

**Reordering and clearing.** `swap_questions(a, b)` is a database function that swaps the `position` of two questions of the same quiz and category, so a question keeps its image when it moves. `clearQuestion` empties one question and removes its image file. Clearing first discards the question's pending saves (`discard('question:{id}:')`), so old or unsaved text is never sent after the clear; after it, the card is remounted (a counter in its key) so its fields start from the cleared row. Closing the clear dialog (confirm, cancel or Escape) puts focus back on that question's ✕ button (`clearButtonId`), and opening a question with `Edytuj` focuses its text field. The "reordering failed" message lives in the category view, so it goes away when the category changes. Deleting a quiz uses the id of the loaded quiz, not the one in the address.

**Storage.** Question images live in the private bucket `quiz-media` (JPG, PNG, GIF or WebP, up to 10 MB), under `{user id}/{quiz id}/{question id}.{ext}`. The extension comes from the file's type (`image/jpeg` gives `jpg`), the ids come from the signed-in user and the loaded quiz and question rows, never from the address, and the policies and the `image_path` check in the database allow only this shape. Only the quiz owner can read or write them, so the browser shows a picture through a signed link (`imageUrl`, valid for one hour and reused for 50 minutes; `forgetImageUrl` drops it). `deleteQuiz` removes the quiz's folder first, after waiting for running uploads.

**Media.** `MediaSection` (`src/editor/MediaSection.tsx`) is the `Brak` / `Obraz` / `YouTube` switch, which saves `media_type` under `question:{id}:media_type`; `MediaEditor` shows `ImageEditor` or `YouTubeEditor` under it. A row keeps its `image_path` and `youtube_url` after the type changes, so anything that plays a question must go by `media_type` only. `is_complete` in the database needs the file name or the link for the chosen type.

**Image uploads.** An upload is unsaved work: the page registers it in the save tracker under `question:{id}:image` (the latest dropped file wins, older queued files are skipped), so the badge, closing the tab, leaving the page and `flushAll` wait for it, and a failed upload shows `failed` and can be retried from the badge. The uploading state, the error and the picture's version live per question in the page, not in `ImageEditor`, so switching category and back shows the truth and a replacement with the same extension reloads the picture. `uploadImage` (`src/editor/images.ts`) uploads the file, asks the page whether it is still wanted and only then saves the row; the page takes the order number of that save at that moment, so a text save that overtakes it doesn't hide its `is_complete`. Clearing a question, choosing `Brak` or `YouTube`, and deleting the quiz cancel the question's uploads and wait for a running one; a cancelled upload saves nothing and its new file is removed unless it overwrote the file the row already points to. The new file is removed after a failed row save only when the server refused the save (the error has a `code`), not when the answer was lost. The old file is removed after the row is saved. A file dropped anywhere on the page is kept from opening in the browser.

**YouTube clips.** `YouTubeEditor` saves only the canonical link (`https://www.youtube.com/watch?v={id}`), after `Wczytaj` or Enter, from `youTubeId` in `src/editor/youtube.ts`, which refuses other hosts, user info, ports, shorts and embeds. Start and end save together (`question:{id}:yt_range`, one patch) and only when the text of both fields is complete: on blur, on Enter, or 800 ms after the last key, from the text as it is then. An invalid time, or an end that is not after the start (an empty start counts as 0), saves nothing, shows its message and drops a value that was waiting. The three checkboxes save together as well. `YouTubePreview` loads the YouTube player script once for the whole page (it gives up after 15 seconds and offers a retry), cues only the chosen fragment, cues it again when the film ends so a replay starts at the fragment's start, mutes as chosen, and builds the player again when the browser reloads its frame (for example after a question is moved). It reports the title and length, which the editor shows in whole seconds. YouTube always shows the film's title in the player, so `yt_hide_title` only matters for the game, not for the preview. Films that can't be embedded (errors 101 and 150) show `Nie można odtworzyć tego filmu poza YouTube.` but still count as complete. Tests never load the real player: they mock `./YouTubePreview`, or give it a fake `YT.Player`.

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

**Tests.** They render `<App history={createMemoryHistory({ initialEntries: [path] })} />` inside the real `AuthProvider`, and mock only `./lib/supabase` (`auth` and `from`). The `renderApp(path, session, profile)` helper in `src/App.test.tsx` sets the starting route, session and stored profile, and returns a function that sends later auth events. The quiz page tests in `src/quizzes/QuizzesPage.test.tsx` also mock `rpc` and have their own `renderApp(path)`, which returns the history and a `send` function for auth events. The editor page tests in `src/quizzes/QuizEditorPage.test.tsx` use a small in-memory fake of the tables with real timers, so tests that wait for an autosave take about a second. Jest-dom is not installed, so assertions use plain matchers such as `toBeTruthy()`.
