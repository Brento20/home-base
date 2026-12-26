---
paths:
  - 'src/service-worker/**'
  - 'src/app.html'
  - 'src/lib/ui/AppStatus.svelte'
  - 'static/manifest*'
  - 'static/splash/**'
  - 'tools/{lockup_svg,make_launch}.py'
---

# The installed app: service worker, offline, launch screens

- A route that only redirects must still be a page (`+page.server.ts` with a `load` that redirects, and an empty `+page.svelte`), not a `+server.ts`: the app's own navigation only knows pages, so `/money/personal` as an endpoint was read as `/money/[groupId]` and 404'd.
- `src/service-worker/index.ts` installs only the built app (one script and one stylesheet with their fonts: `output.bundleStrategy: 'single'` in vite.config.ts, so the whole app is ~250 KB compressed in one file and opening it is a handful of requests, not ninety), the display font and the offline page; icons and other static files are kept the first time they're asked for. Pages are network-first with a 4 second timeout, falling back to the saved copy, then `static/offline.html`. Navigation preload is on (enabled in `activate`, read as `event.preloadResponse` in `fromNetworkFirst`): iOS starts the page request while the stopped service worker wakes, instead of after. Saving a page also saves its data, because SvelteKit can't fall back offline from a missing data file. `/data` (the data layer) isn't kept by the service worker, only sent again if it stalls. Match cached files with `ignoreVary`.
- Never cache non-GET requests. Signing out (`POST /logout`, or landing on `/welcome`) deletes the `pages` cache.
- Test offline behaviour against `npm run build` and `vite preview`, not the dev server.
- `AppStatus.svelte` shows the offline pill and the update notice; the new service worker only takes over when Refresh is tapped.
- Launch screens in `static/splash/` and the lockup inside app.html's launch overlay both come from one SVG of outlines (`tools/lockup_svg.py`: "hb" in Geist 700, "home base" in Geist 500 at the same width), so iOS's launch image and the overlay are the same drawing in the same place (30vw, centred). Run `python3 tools/make_launch.py static` (needs `pip install fonttools brotli uharfbuzz`): it renders every splash size and rewrites the SVG between the `<!-- launch-lockup -->` markers. The overlay must never load its logo as an image (it arrives a frame late and flicks). Add a size in the script and in `app.html` when a new iPhone screen appears, and bump the `?v=` on the splash links when they change, since iOS caches launch images (an installed app may need removing and re-adding from the Home Screen to pick up new ones).
- The launch screen carries on into the app: `.launch` at the top of `app.html` paints the same picture, holds until the page has loaded and at least 1.5s, then the backdrop fades (0.9s) before the logo (0.8s, 0.55s later, easing up a touch in size), gone after about 3s. Only when opened from the Home Screen, once per session (`hb-launched` in sessionStorage); a browser tab never sees it. Its styles sit in <head> so it's never drawn bare; its backdrop and logo are their own layers from the first frame (`will-change`), since iOS repainted them, with a flash, when they were promoted at the start of the fade. Nothing may restyle the page while it fades: adding stylesheets (each tab's code brings some) flashed it mid-fade, so `preloadTabs` waits for the `hb-launch-done` event it sends when it's removed. Anything else that injects CSS or repaints the whole page soon after opening should wait for it too.

- The service worker hands every response to the page as it starts arriving and saves its offline copy in `event.waitUntil`. Never `await cache.put` before returning: it waits for the whole body, which stalls every navigation and breaks streaming.
