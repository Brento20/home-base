---
paths:
  - 'src/lib/features/letterbox/**'
  - 'src/routes/*app*/games/letterbox/**'
  - 'src/routes/letterbox-roll/**'
  - 'tools/make-letterbox-words.py'
---

# Letterbox, the word game

- Letterbox (`features/letterbox/`, `/games/letterbox`, migration `20261230000000_letterbox.sql`): one five-letter word a day, the same for everyone, new at 2am Sydney time (`puzzleDay`, DST-proof). Six goes; a hint from the third (a clue Claude writes when the day is set, or one letter in its place: `hintPosition`), one a day and marked on the result.
  - The word is the secret: `letterbox_days` has no grants for phones, and plays (`letterbox_plays`) are written only by the server, with the secret key (`#lib/server/admin.server.ts`, shared with calendar sync), so a phone never has the answer before it's over and can't write a score. Phones read their own plays. Every admin write is for `myId(locals)` alone.
  - Words: `words.server.ts`, written by `tools/make-letterbox-words.py` (SCOWL and word-list, with SCOWL's notice): about 2,000 everyday answers plus a rude list, no slurs; about 12,600 accepted guesses. Both are one alphabetical string searched by halves (`inWordList`), no Set to build on a cold start.
  - The day is set by `rollLetterbox` (POST `/letterbox-roll`, the Worker's 5-minute schedule, `tools/add-schedule.mjs`, same secret-key door as calendar sync: `job-door.server.ts`), or by the first player if the job hasn't run (`dayFor`). A new random unused answer each day, numbered on from the last.
  - Who's played (`playersToday`): everyone you live with and your friends see that you've played; your grid and score (colours, never letters) only once you share (`shared_at`). A challenge postcard shares it too: `sendChallenge` sends an ordinary postcard, then stamps `postcards.letterbox` from the server's copy of your play (a trigger stops phones setting it). The feed shows it on paper (`GamePostcard`), with Play, or the head to head once you've played that day (`withMine`).
  - Today: a card in the row (`LetterboxCard`, the `letterbox` piece), second, first when nothing's on, last once played; it doesn't count toward "cards shown". The tab bar steps aside on the game (`TabBar`, `away`), and `html[data-game]` drops the page's bottom padding and fade so the keyboard has the bottom of the screen. Motion: rows turn over tile by tile (480ms, 90ms apart), a bad word shakes, a win bounces and bursts (`Celebrate`), all off with Reduce Motion. Typing carries on while a row turns; an Enter pressed meanwhile goes when it lands.
