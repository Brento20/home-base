---
paths:
  - 'src/lib/features/{today,feed,points}/**'
  - 'src/routes/*app*/+page*'
  - 'src/routes/*app*/{feed,summary,points}/**'
  - 'src/lib/display*.ts'
  - 'src/lib/features/account/{Display,Appearance}Settings.svelte'
  - 'src/routes/*app*/profile/preferences/+page.svelte'
---

# Today, the home feed and display preferences

## Today

- Today has no add field: the + top right (`NewButton`, Task first) is the one way to add, as on every tab. Under the day's line sits the week's scores in words (`ScoreAvatars.svelte`, `scoreParts` in `features/points/score-line.ts`): the faces at 26px, then "CJ 2, you 1", highest first (a tie keeps the home's order; "You" when you lead), and a chevron to Points. VoiceOver hears "Scores this week: …".
- Today's summary line sits on its own row under the date, as wide as a card, its two lines balanced (`text-wrap: balance`), and shows two lines (a tap shows the rest). The plain line stops adding sentences past `PLAIN_MAX` (90 characters), skipping any that won't fit; the AI is asked for 85 and a line over 110 is dropped for the plain one.
- Every card in the row is a `TodayCard` (chores, your goal, each game) and every slim row in the compact list a `TodayRow`: a new one brings only its words, its drawing for the corner and how much room that needs (`clear`). `PlayedBy` is who's had a game, `DoneButton` the round tick.
- Under Today's card row is a slim track whose bar follows the scroll position every frame (ComingUp `moveIndicator`, written straight to a CSS variable, no Svelte state), not page dots that jump when a card settles. The bar is one card's share of a track up to 72px wide; tapping the track jumps to that card.
- Today is sized so Plan dinner and Post update (compact 64px tiles, icon beside the words) sit above the tab bar on a standard iPhone: keep the Shopping card to its one-line subtitle and the stack gap at 24px when adding to it.
- Today's line under the date (`features/today/week-summary.ts`, `week.server.ts`, `WeekSummary.svelte`): the facts are today-first (your chores by title, tonight's dinner and cook, today's plans) plus who owes whom by name (`myDebts` on each money group). The plain line always shows; the cheeky AI line swaps in and is kept in localStorage against `factsKey` (the day plus the facts), so it's asked for at most once a day unless a relevant fact changes. An empty answer is retried after an hour. `numbersCheckOut` throws away any AI line with a number that isn't in the facts.
- New homes see `GettingStarted` on Today (`features/today/getting-started.ts`): four steps ticked by what the home has done, hidden for good by the `hb_started` cookie once done or dismissed.

## Feed

- Today brings only the newest 3 feed posts with the page (`FEED_FIRST_PAGE`), so the page and its refresh stay light. FeedSection fetches older ones from `GET /feed/older?before=<ISO>&limit=5` as the end nears, keeps them in its own state, and refetches those (one request) whenever the page's data changes, so reactions and replies on them stay current.

## Preferences

- Display preferences (`src/lib/display.ts`, migration `20261128000000_display_prefs.sql`): each person's own way to make home base calmer, never the home's. Five settings on You & friends › Preferences › Calmer screens and Today (`DisplaySettings.svelte`): Reduce glow effects, Steady placeholders, Daily summary, Cards shown (1, 3, 5, All) and Layout (Cards or List). They live in `profiles.display_prefs` (a small JSON object; the app keeps only what `parseDisplay` recognises and defaults the rest, which is home base as designed), read in hooks with the profile on every request (`locals.display`, the app layout's `display`), so the first paint is already right; sample mode keeps them in the `hb-display` cookie. A change shows at once (`setDisplay` in `display.svelte.ts` keeps it on the phone, sets `data-glow` on <html> and steadies words) and saves to POST /account/display after 400ms. Reduce glow is one rule in tokens.css (`html:root[data-glow='low']`: backdrop glows at about a third, no `--glow-event`; card edges, the selected card's tint, focus rings and the AI ring stay) and stops the backdrop drift. Steady placeholders makes `pick` always return the first line and placeholder reels hold on the field's own placeholder (`isSteady`). Cards shown and Layout only change how Today's coming-up is presented (`ComingUp` `limit`/`layout`, `ComingUpList` for the list): same items, same order, same ticks, and the rest always one tap away with "Show N more" (the true count). Chores' due wording is shared by cards and rows (`taskWhen`, `canFinish` in coming-up.ts).
