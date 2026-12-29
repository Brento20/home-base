# home base

Household app for friends who live together: SvelteKit 3 + Supabase on a Cloudflare Worker, installed on each person's iPhone. Svelte 5 runes, TypeScript, plain CSS.

This file is read in every session, so it holds only what every job needs. The detail is in `.claude/rules/`, one file per area, and loads by itself when you open a file it covers. If it hasn't (you searched, or edited with a script), read the area's notes before changing its code. Don't read the others.

## Where things are

`src/routes/` assembles screens and handles form actions. `src/lib/features/<feature>/` owns components and `*.server.ts` data functions. `src/lib/ui/` is shared pieces, `src/lib/server/` server-only helpers.

| Area                            | Code (`features/…`, then routes)                                                | Notes in `.claude/rules/` |
| ------------------------------- | ------------------------------------------------------------------------------- | ------------------------- |
| Today, home feed, points        | `today` `feed` `points`; `(app)/+page.svelte`                                   | `today.md`                |
| Plans                           | `plans`; `(app)/plans`                                                          | `plans.md`                |
| iCloud calendars                | `calendar`; `calendar-sync`, `profile/preferences/calendars`                    | `calendar.md`             |
| Lists, Shopping, tasks          | `lists` `tasks`; `(app)/lists`                                                  | `lists-and-tasks.md`      |
| Dinner and recipes              | `recipes`; `(app)/dinner`, `(app)/lists/dinners`                                | `dinner.md`               |
| Money                           | `expenses`; `(app)/money`                                                       | `money.md`                |
| Home, notes, people, postcards  | `home` `homes` `household` `notes` `sitter` `friends` `notifications` `account` | `home-and-people.md`      |
| Training, Hevy, Apple Health    | `training` `hevy`; `(app)/training`, `(app)/workout`, `health`                  | `training.md`             |
| Goals for the year              | `goals`; `(app)/goal`                                                           | `goals.md`                |
| Weather                         | `weather`                                                                       | `weather.md`              |
| Letterbox                       | `letterbox`; `(app)/games/letterbox`                                            | `letterbox.md`            |
| Baoyu (called mahjong in code)  | `mahjong`; `(app)/games/baoyu`                                                  | `baoyu.md`                |
| Bin Chicken                     | `binchicken`; `(app)/games/bin-chicken`                                         | `bin-chicken.md`          |
| How it looks, forms, copy       | `ui`, `styles`, `copy/voice.ts`                                                 | `look.md`                 |
| Motion, themes, gestures        | `ui/motion.ts`, `ui/page-transitions.ts`, `ui/theme.ts`                         | `motion.md`               |
| Snow globe, Skinny dip          | `ui/snow-globe.ts`, `ui/pool-light.ts`                                          | `effects.md`              |
| Loading, saving, speed          | `data`, `ui/screen.ts`, `ui/save.svelte.ts`, `hooks.server.ts`                  | `data.md`                 |
| Database, security, privacy     | `server`, `supabase/migrations`, `routes/privacy`                               | `server.md`               |
| AI helpers                      | `server/ai.ts`, `ui/AssistBox.svelte`                                           | `ai.md`                   |
| Service worker, offline, launch | `src/service-worker`, `app.html`                                                | `installed-app.md`        |
| Icons                           | `icons`                                                                         | `icons.md`                |
| Tests, handing back             | `e2e`, `e2e/feature-map.ts` (every page and setting, and how you get there)     | `testing.md`              |

## Working without waste

- Start from the table, then search inside that area. Don't tour the project or re-read files you've just edited.
- Never open these whole, search them: `e2e/journeys.spec.ts`, `src/lib/server/sample-data.ts`, `src/lib/features/mahjong/jade-cabinet.json`, `mahjong/board/faces.json`, `recipes/library.json`, `letterbox/words.server.ts`, `src/lib/icons/glyphs.ts` (generated).
- `npm run verify` runs formatting, lint, types and unit tests, and prints a line each, or only what failed. `npm run verify -- --e2e "Plan extras"` also builds and runs the matching journeys on the Worker; `--e2e all` runs every one (about 7 minutes), for wide changes and before a big release.
- `npm run look -- /plans /money` photographs pages in sample mode, light and dark, into one picture: `test-results/look/sheet.png`. `--dark` or `--light` for one, `--text 23` for Larger Text, `--width 320` for a small phone. Look at the sheet instead of writing a script.

## Always

- Imports are `#lib/….js`; config is in `vite.config.ts`; env vars are declared in `src/env.ts` and read from `$app/env/private`.
- With no `.env` the app runs on in-memory sample data. Every feature must work in that mode.
- Homes hold any number of people: never assume two. Times go through `src/lib/time.ts` in the home's zone, money is integer cents in the home's currency.
- Supabase stays server-side, with row-level security on every table. Opening a page never writes to the database. A new table also goes in the privacy page and the data download.
- A schema change is a new file from `npm run db:new <name>`: additive, and pushed before the code that needs it.
- Forms save through `ui/save.svelte.ts`, never a hand-written `use:enhance` callback. Tabs load with `screen()` and other pages with `page()` (`ui/screen.ts`); assume 300 ms for every request.
- Look first for the shared piece: `PageHeader`, `BackLink`, `GameBar`, `SaveDock`, `ActionDock`, `ConfirmDelete`, `Sheet`, `CardRow`, `TodayCard` (Today's row), `ChallengeSheet` (games), `GlassSurface`, `Avatar`, `Icon`, and the classes in `forms.css` and `grouped.css`.
- Use the tokens (`styles/tokens.css`) for colour, corners, type and time: no raw colours, no text sizes in px. Headings are the display face. It must be right in light and dark, and at Larger Text.
- Animate only transform and opacity, with nothing blurred or filtered underneath, and respect Reduce Motion. Tap targets are 44px.
- Copy is warm, plain Australian English, and lives in `copy/voice.ts`.
- Say what a thing is for in a short comment at the top of its file; add a unit test with new logic and a journey step with a new screen.

## Handing back

`npm run verify`, commit on `main`, and leave deploying to Brenton: `npm run db:push` (only with a new migration), `npm run deploy`, `git push`.

Update the area's notes in the same commit, by changing the line that's now wrong rather than adding another. Write down what the code can't say (why, what was tried, what breaks), not what it does. `src/lib/claude-notes.test.ts` keeps this file and each notes file small, and checks that their paths still match something.
