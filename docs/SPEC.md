# Friendquiz – implementation spec

Web app for hosting pub-quiz nights with friends. Desktop/laptop first, responsive. **All UI copy is in Polish** – take exact strings from the design files in `design/`, except where "Where the design files are out of date" below says otherwise.

Items marked *(proposed)* are details filled in while writing this spec, not confirmed decisions.

## Design reference

`design/*.dc.html` are the approved wireframes (plain HTML + inline styles; ignore the `<x-dc>`, `<sc-for>` tags and the `DCLogic` script – they're the design tool's templating; sample data lives in each file's `renderVals()`). Recreate them with Tailwind + shadcn/ui; don't copy the markup 1:1. `design/canvas.json` lists every screen with its title.

| Screen | File | Route (suggested) |
|---|---|---|
| Login (Google only) | Login.dc.html | `/login` |
| First login – profile | Register.dc.html | `/onboarding` |
| My quizzes | Main.dc.html | `/quizzes` |
| New quiz modal | CreateQuiz.dc.html | modal on `/quizzes` |
| Quiz editor | QuizEditor.dc.html (+ MobileEditor for small screens) | `/quizzes/:quizId/edit` |
| Teams before game | Teams.dc.html | `/quizzes/:quizId/play` |
| Presenter controls | Presenter.dc.html | `/host/:sessionId` |
| Score entry (admin only) | ScoreEntry.dc.html | panel/modal inside `/host/:sessionId` |
| Audience screen – all slides | Lobby, CategoryIntro, QuestionText, QuestionImage, QuestionVideo, AnswersRecap, Scoreboard, Bonus (reused for tie-breakers), FinalScores | `/screen/:code` |

### Where the design files are out of date
The bonus question was replaced by tie-breakers and the app was renamed after the wireframes were made. This spec wins over the files. The new Polish strings are *(proposed)*.

| File | Design says | Use instead |
|---|---|---|
| Login, Register, Main | PubQuiz | Friendquiz |
| Main, QuizEditor, MobileEditor | „▶ Graj” / „▶ Rozpocznij grę” always active | disabled until the quiz is finished |
| CreateQuiz | 1 pytanie bonusowe | 1 pytanie dogrywkowe |
| QuizEditor | ★ Pytanie bonusowe · 0/1 | ★ Dogrywka · 0/1 |
| Lobby | 9 kategorii · 45 pytań · 1 bonus | 9 kategorii · 45 pytań |
| Lobby | Kategorie 7–9 + bonus | Kategorie 7–9 |
| Bonus | PYTANIE BONUSOWE / Ostatnie pytanie | DOGRYWKA / Dogrywka |
| Presenter | ★ Pytanie bonusowe, Odpowiedź bonusowa | ★ Dogrywka, Odpowiedź · dogrywka (in every game) |
| FinalScores | Remis? Rozstrzyga pytanie bonusowe. | Remis? Rozstrzyga dogrywka. |

Not designed yet: the tie-breaker editor (numeric answer), the admin's guess entry, the tie-breaker answer slide, and the scoreboard and final results with more than 6 teams.

### Design tokens
- Primary `#4F46E5`, dark `#1E1B4B`, surface `#F5F7FF`, accent/yellow `#FBBF24`, success `#15803D`, danger `#B91C1C`
- Category colors (1–9): `#4F46E5 #0E7490 #BE185D #C2410C #15803D #7C3AED #0F766E #A16207 #B91C1C`
- Team colors: `#4F46E5 #BE185D #0E7490 #C2410C #15803D #7C3AED`, repeated from the start after the sixth team *(proposed)*
- Font: Inter. Colored accent bars are straight (no rounded corners on the side with the bar).
- Audience slides are 16:9, dark (`#1E1B4B`), scale to fit the screen.

## Stack
React 19 + TypeScript (strict) + Vite, TanStack Router + TanStack Query, Tailwind + shadcn/ui, Zod, React Hook Form, Zustand (presenter state). Backend: Supabase (Auth, Postgres, Storage, Realtime).

## Auth
- Supabase Auth, **Google provider only**. No email/password, no separate sign-up.
- First login creates the account → `/onboarding` (display name prefilled from Google) → `/quizzes`. Afterwards login goes straight to `/quizzes`.
- Each admin sees **only their own quizzes**. No per-quiz passwords.
- Audience screen (`/screen/:code`) needs no login.

## Game rules
- Quiz = 9 categories × 5 questions + 1 tie-breaker question. There is no bonus question.
- Rounds: categories 1–3, 4–6, 7–9.
- Question media: none, image (upload to Storage) or **YouTube link only** (no video upload). YouTube has start/end time, sound on/off, autoplay, "hide video title".
- Scoring: teams are entered before the game. After each round the admin enters points per team per category (0–5, empty = 0), then the scoreboard is shown to players. Final results with podium at the end.
- **Teams:** no maximum. When the rows no longer fit the 16:9 slide, the scoreboard and the final results first shrink them, then split into pages that the admin steps through with "Następny" *(proposed)*.

### Finished and unfinished quizzes
- An unfinished quiz cannot be played. "Graj" and "Rozpocznij grę" are disabled, `/quizzes/:quizId/play` redirects to the editor, and creating a game session checks it again.
- A quiz is finished ("Gotowy", 46/46) when all 9 categories have a name and all 46 questions have an answer and either text or media. A question with media type image or YouTube needs its image or a valid link, and then its text may stay empty (the tie-breaker too). In the editor a closed question with media and no text reads `Bez treści` instead of `Puste – dodaj pytanie`; on the answers slide its question line stays empty. On the TV such a question shows only its media (and its A/B/C tiles), centred, with no number above it; the header still names the question.
- A category question is either open (`Otwarte`, one `Poprawna odpowiedź`) or A/B/C (`A/B/C`): the `Typ pytania` switch above the text. An A/B/C question has three answer fields (`Odpowiedź A`, `B`, `C`), each with a `Poprawna` checkbox; exactly one can be checked (checking one unchecks the others, unchecking leaves none), and the correct field turns green. It is complete when all three options are filled and one is checked. Switching back to open keeps the options. On the TV the options are three tiles (letter in yellow, then the text) under the question; with a picture or film the media is shown at 75% to make room. The question payload carries the options, never which one is correct. The answers slide and the presenter show the letter and the text of the correct option (`B. Londyn`). The tie-breaker stays a number question.
- A YouTube clip can be set to `Tylko dźwięk`: the TV plays its sound and shows a music note in the clip frame instead of the picture.
- The answer of an open question can have bold parts (the `B` button next to the field, or Ctrl/⌘+B). Answers show in regular weight on the TV answers slide and in the presenter's answer box, with only the marked parts in bold.
- An open question card has a `−` button (`Zwiń pytanie`) before ↑ ↓ ✕ that closes it back to its row. A closed row with a picture or a YouTube clip shows a small preview of it (the picture, or the film's thumbnail) where the `Obraz` / `YouTube` tag was; the tag stays while no file or link is set or the preview can't load. The phone rows show the same preview.

### Tie-breaker
- One tie-breaker question per quiz, played in every game after the round 3 scoreboard, whatever the number of teams. Its answer is a number, usually a large one. Every team writes a guess; the admin types them all in.
- The question is written in the quiz editor beforehand. It can have media, like regular questions.
- After reading the question, the presenter starts a one-minute countdown (`Odliczanie na ekranie`, `▶ Start`, `↺ Od nowa`). The TV shows it under the question (`1:00` → `0:00` with a bar, then `Czas minął!`); it goes away with the next slide.
- The tie-breaker question comes right after question 5 of category 9, before the answers of round 3. The presenter types the guesses on the same step as the round 3 points, and the tie-breaker answer comes right before the final results; there is no scoreboard after round 3.
- Podium: teams tied on points for a place that touches the podium (1–3) are ordered by how close their guess is, above or below the answer: the closer team takes the higher place. One question settles every such tie. Equally close guesses share the place, and a team without a guess comes after the teams with one. Ties that start below the podium, and ties on the scoreboards between rounds, share a place: 1, 2, 2, 4.
- Consolation prize („Nagroda pocieszenia”): among the teams outside the podium (place 4 and below after the tie-breaker), the team with the closest guess wins it. Podium teams' guesses don't count for it. Equally close teams share it. Nobody gets it when no team outside the podium has a guess, so there is none with 3 teams or fewer.
- The answer slide lists every team's guess, closest first, with the place won next to the teams that were tied on the podium („1. miejsce”) and the consolation prize highlighted. The final results name the prize winners under the table.
- The tie-breaker adds no points. It only decides the order, so the maximum stays 45.

### Slide sequence (generated, admin advances manually)
```
Start (Lobby)
for round in 1..3:
  for category in round:
    Category intro
    Question 1..5
  if round 3: Tie-breaker question
  Answers recap (15 questions of the round, answers hidden)
  Reveal answer 1..15 (each press shows one more answer, column by column)
  if round 1 or 2: [admin-only: score entry]  →  Scoreboard
  if round 3: [admin-only: score entry and tie-breaker guesses]  →  Tie-breaker answer
Final results (empty podium), then 3rd place, 2nd place, 1st place, the other places
Final results, further pages
```
This gives 63 audience slides (more when the scoreboards or final results need more pages), plus 15 reveal steps on each answers slide. A reveal changes the slide in place: the questions stay, the answer line of each question is kept empty until its turn and the answer fades in. Previous hides the last revealed answer again, and the presenter's slide list and slide counter show the answers slide once.

The first page of the final results is revealed the same way. It opens with the title and an empty floor; each press raises the next podium place out of the floor (3rd, then 2nd, then 1st), and the team names, points and crown fade in after the block. The last press brings in the table of the other places from the side, with the consolation prize and the tie note (with 3 teams or fewer these come with the 1st place). A place nobody holds is skipped, and teams that share a place rise together. Ending the game on any of these steps leaves the whole podium on the screen.

## Data model (Postgres)
```
profiles     (id uuid pk = auth.users.id, display_name text, created_at)
quizzes      (id uuid pk, owner_id uuid → profiles, name text, created_at, updated_at)
categories   (id uuid pk, quiz_id → quizzes on delete cascade, position int 1..9, name text, unique(quiz_id, position))
questions    (id uuid pk, quiz_id → quizzes on delete cascade, category_id → categories null (null = tie-breaker),
              position int (1..5 in a category, 1 for the tie-breaker), text text,
              answer text (category questions), answer_number numeric (tie-breakers),
              media_type text check in ('none','image','youtube'),
              image_path text, youtube_url text, yt_start int, yt_end int,
              yt_sound bool default true, yt_autoplay bool default false, yt_hide_title bool default true)
game_sessions(id uuid pk, quiz_id, owner_id, code text unique (short, for /screen/:code),
              current_slide text (slide key, not an index, because tie-breaker slides are added during the game),
              status text, created_at)
teams        (id uuid pk, session_id → game_sessions on delete cascade, name text, color text, position int)
scores       (team_id → teams on delete cascade, category_position int 1..9, points int check 0..5,
              primary key (team_id, category_position))
tiebreak_guesses (team_id → teams on delete cascade, question_id → questions on delete cascade,
              guess numeric, primary key (team_id, question_id))
```
- Creating a quiz also creates 9 empty categories and 45 + 3 empty questions (DB function or transaction).
- Storage bucket `quiz-media`, path `{owner_id}/{quiz_id}/{question_id}.{ext}`.
- **RLS**: every admin table is restricted to `owner_id = auth.uid()` (child tables via join to quiz/session).

## Presenter ↔ audience sync
- Use a Supabase Realtime **broadcast** channel per session (`session:{code}`), so the audience screen works on another device (TV, second laptop).
- The presenter sends only what the current slide needs to render. **Never send answers to the audience before the answers-recap slide, or a tie-breaker's answer and guesses before its answer slide.**
- Audience screen on join asks for the current slide (presence/"sync" message) so a reload recovers.
- Keyboard: ← → in presenter, "Black out screen" toggle.

## Suggested build order (one Claude Code session/PR each)
1. Scaffold: replace React Router with TanStack Router in the existing app, then add Tailwind + shadcn, tokens, login + onboarding, the `profiles` table (onboarding saves to it), protected routes. Vite, the Supabase client and Google sign-in already exist.
2. DB migrations + RLS + quiz list + create/delete quiz.
3. Quiz editor (categories, questions, tie-breakers, image upload, YouTube link with preview & validation, autosave, finished/unfinished status).
4. Audience slide components (all 16:9 slides) with mocked data + a slide-sequence generator with unit tests.
5. Game session: teams setup, presenter view, realtime sync, `/screen/:code`.
6. Scoring: score entry, scoreboard (with rank change), tie-breakers, final results.
7. Responsive pass + Playwright e2e for the happy path.
