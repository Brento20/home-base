---
paths:
  - 'src/lib/server/**'
  - 'src/hooks.server.ts'
  - 'src/env.ts'
  - 'supabase/**'
  - 'src/lib/{link-token,local-path,time,home,photo-sizes}*.ts'
  - 'src/lib/ui/photo.ts'
  - 'vite.config.ts'
  - 'wrangler.jsonc'
  - 'src/routes/privacy/**'
  - 'src/routes/release-notes/**'
  - 'src/routes/account/export/**'
  - 'src/lib/features/account/{stage,export,account.server,delete-account}*.ts'
  - 'src/routes/account/delete/**'
---

# Database, security, privacy page, links, photos

## Database

- Supabase calls stay server-side. Every table has row-level security scoped to the household. Schema changes are a new file from `npm run db:new <name>` in `supabase/migrations/`, tried on a scratch database, then applied with `npm run db:push` (the Supabase CLI records what the live database has had; `npm run db:status` shows it). Additive changes with defaults go first and the code that needs them deploys after.
- Database errors never reach the screen as raw Postgres text: throw with `dbError(problem)` and return form failures with `friendlyMessage(problem)` from `src/lib/server/db.ts`. It logs the real error and shows a plain one, except our own `raise exception` messages (code P0001), which are written for people.
- An id from an address goes into a PostgREST `.or()` filter string only after `isUuid` (`server/db.ts`); `.eq()` and friends encode values themselves.
- `dbError` turns a malformed id (22P02) into a 404.
- New tables go into the data download (`routes/account/export`) and the privacy page. The download asks for every table in one call (`download_my_data`, migration `20261231000300`), as the person, with every row: one by one the API stops at 1,000 without saying so. A table that can't be read is named under `couldNotRead` in the file. `letterbox_plays` is closed to phones, so the server reads it (`myLetterboxPlays`).
- Dates and times go through `src/lib/time.ts`, in the home's time zone; money in its currency. Both come from `src/lib/home.ts`: `homeSettings()` is the current request's home on the server (hooks.server.ts reads `households.time_zone` and `currency` into `locals.home` and points the module at it) and the app layout's `data.home` on the phone. Never fix a zone or currency in code; the app's language stays Australian English (`LOCALE`). Owners change them in Home settings › Where home is (the save reloads the page so everything redraws). Database functions that need "today" read the home's `time_zone` too (`complete_task`, `household_scores`).

## Requests and the Worker

- `hooks.server.ts` puts every request in one of four stages (signed out, profile, home, ready) and `src/lib/features/account/stage.ts` decides which routes each stage may open. New routes go in the matching group: `(public)`, `(setup)` or `(app)`.
- Cloudflare Workers refuse random ids, timers and I/O while a module loads, so code the hooks import must have no such side effects at the top level (sample-data.ts makes ids as it loads, so the hooks import `sample-home.ts` instead). The Worker journeys catch this; the dev server doesn't.
- Security headers: a Content Security Policy in nonce mode (vite.config.ts; only the app's own scripts run; inline scripts in app.html carry `nonce="%sveltekit.nonce%"`; styles may be inline), plus HSTS, nosniff, no framing and a strict referrer and permissions policy (hooks.server.ts). Adding an outside image, font or script host means adding it to the CSP.
- Links back into the app (`next` after signing in, `then` after deleting a post) go through `isLocalPath` (`src/lib/local-path.ts`): it refuses `//host`, `/\host` (browsers read that as `//host`), and spaces or control characters. Use it for any address that comes from a link.
- All link tokens (invite, friend, house-sitter) share `src/lib/link-token.ts`, and a newly made link is shown once with `ShareLink.svelte`.
- With no `.env`, the app runs on in-memory sample data (`src/lib/server/sample-data.ts`); keep new features working in that mode.

## Privacy, release notes, data download

`/privacy` and `/release-notes` (open to every stage, both drawn in `src/lib/ui/InfoPage.svelte`) are linked from sign-up and Home › Help & privacy, Release notes just under Privacy. `/privacy` must stay true to what the app keeps and where, in detail: every table, storage bucket, cookie (the table in the page, with how long each lasts), what's kept on the phone (the data layer's IndexedDB copy, the service worker's caches, localStorage keys), outside service and how long things are kept; update it with any of those. `/release-notes` gets a section per version, newest first, under the Home Screen install guide. Download my data (`/account/export`) lists every table a person can see; a new table goes in its `TABLES`, and a column that unlocks or reaches something goes in `KEEP_OUT` (`features/account/export.ts`). Home › Help & privacy has feedback, privacy, Download my data (`/account/export`, JSON through row-level security, then `features/account/export.ts` leaves out secret notes' bodies, push keys, sitter token hashes and iCloud addresses).

## Deleting an account

- `/account/delete` (`features/account/delete-account*.ts`, migration `20261231000800`): password checked again, files removed through the Storage API while there's still a record of whose they are, then `auth.admin.deleteUser`. The database half is a trigger on that delete (`erase_person`), so the dashboard does the same. It needs `SUPABASE_SECRET_KEY`; without it the page says to email.
- Brenton's choice: posts, replies and postcards go; plans, lists, jobs, notes and recipes stay without a name; shared money stays under a stand-in "Former housemate" profile (`is_former`) with a new id, so balances hold and an old session has no profile to write to. That's why `profiles.id` no longer references `auth.users`.
- A new table that names a person: `on delete cascade` or `set null` is enough, unless it's `not null` and shared (repoint it in `erase_person`), copies their name, or keeps their id in an array or JSON (clear it there). A new bucket goes in `account_files`. A before-update trigger that puts an old id back stops `set null` working (`keep_expense_group_kind` did).

## Photos

- Small photo copies (`src/lib/photo-sizes.ts`, `src/lib/server/photo-files.ts`, migration `20261205000000_small_photo_copies.sql`): where a photo shows small (avatars of 64 px or less in `Avatar.svelte`, `RecipeShelf` tiles and `PostcardList` thumbnails, the note form's previews), it loads a copy whose shorter side is 192 px (JPEG 0.8, about a tenth of the size), saved beside the photo as `<name>.small.jpg`. The phone makes it when the photo is chosen (`smallCopy`/`trySmallCopy` in photo.ts, from the shrunk photo) and sends it as `<field>Small` (`setPhoto`); the server pairs it with the photo as it reads the form (`pairSmall`), uploads it after the photo (`uploadSmall`; a failure only costs the copy), and removes both together (`withSmall`). Photo routes take `?size=small` (`smallUrl` builds it, `wantsSmall` reads it) and fall back to the full photo when there's no copy (`downloadPhoto`). Avatars, recipe and note photos are allowed by folder, so their copies needed no policy change; postcard photos are allowed by the postcard's path, so the migration lets the receiving home see and remove the copy, and leaves copies out of the 40-a-day upload count. Feed photos and receipts never show small, so they have none. Photos from before this get theirs from `tools/make-small-photos.mjs` (dry run first, `--write` to make them; needs a secret key, kept out of .env). A new place showing a photo small: `smallUrl` it, and make sure its upload sends the copy.
- The home feed's photos live in the private `feed-photos` bucket under `<household id>/`, served through `routes/(app)/feed/photos/[postId]`; shrink photos in the browser with `src/lib/ui/photo.ts` before upload.
