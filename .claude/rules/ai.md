---
paths:
  - 'src/lib/server/ai*.ts'
  - 'src/lib/ui/{AssistBox.svelte,ai-fill.ts}'
  - 'src/lib/styles/ai.css'
  - 'src/lib/features/**/{quick,import,place-lookup,week,builder,gear}.server.ts'
---

# AI helpers: how they ask, fill, wait and are marked

- AI helpers go through `src/lib/server/ai.ts` (server-only; `askForJson` returns null on any failure). A helper only ever fills an ordinary form for a person to check and save, never saves by itself. Each person gets `AI_PER_MINUTE` (10) calls a minute: Cloudflare's rate limiter (`AI_LIMITER` in wrangler.jsonc) deployed, a count in memory elsewhere; over it, the helper fails like any hiccup. Its action returns `{ assist: 'filled', values }` or `{ assist: 'failed' }`; the page shows `AssistBox` (or the Tasks ✨) only when `data.ai` is true and remounts the form with `{#key form}` so filled values show. A failure shows an `AI_OOPS` line (voice.ts) and focuses the form. Pages with a helper use named actions (`create` plus the helper's), since SvelteKit can't mix a default action with named ones. Facts sent to the AI are always worked out on the server, never taken from the browser. Both models think before answering and the thinking counts towards `max_tokens`, so a helper's `maxTokens` is the answer alone and `MODELS` in ai.ts adds the room (and sets `effort`); `[ai] stopped early: max_tokens` in the logs means it needs more.
- AI is always marked the same way: the sparkle icon (drawn in the spectrum gradient, so it only ever means AI), "with AI" in the wording, a specific busy message ("Reading the recipe page…"), and the spectrum ring from `src/lib/styles/ai.css`: `.ai-busy` on the button while it works, then `markFilled` (`src/lib/ui/ai-fill.ts`) rings each field it filled, fading after a few seconds or on edit. Every fill offers Undo (`snapshot` before, `restore` after). A field drawn inside a wrapper rings the wrapper if it has `data-ai-ring`.
- AI helpers say more as a wait drags on (`AI_WAIT` in voice.ts): a line after 4 seconds, then a way out after 12 ("I'll do it myself"), which drops the request, stops the Claude call (`stopWhen` in ai.ts follows the request's own signal) and puts the focus in the form.
- `AssistBox` posts to `?<page query>&/describe`, not `?/describe`: SvelteKit answers a success with the action's address as where you are, and a bare `?/describe` would drop New plan's `?text=` and reload the page empty.
- A form with a ✨ button before its main button needs a hidden default submit first (see TaskAddForm), or Return on the keyboard runs the AI instead.
