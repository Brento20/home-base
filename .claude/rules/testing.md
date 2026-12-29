---
paths:
  - 'e2e/**'
  - 'playwright.config.ts'
  - 'src/**/*.test.ts'
  - 'tools/{verify,look}.mjs'
---

# Tests, the feature map and handing work back

- Before handing work back: `npm run check` (types), `npm run lint` (Prettier, then ESLint), `npm test` (Vitest unit tests, `*.test.ts` beside the code), `npm run build` (vite build, then the Worker's schedule), then `npm run test:e2e` (Playwright journeys in `e2e/` at phone size, on sample data) and `E2E_WORKER=1 npm run test:e2e` (the same journeys on the built Cloudflare Worker). Without Playwright's own browser installed, the journeys and the tools use the computer's Chrome. Journeys must pass on any date: today's Bin Chicken place, and the goal card around New Year, both change with it. GitHub Actions (`.github/workflows/ci.yml`) runs all of it on every push. Add a unit test with any new pure logic and a journey step with any new screen. Every page and setting is listed in `e2e/feature-map.ts` (the feature map), and `e2e/reachability.spec.ts` checks the app against it in every run: a page file not on it, a page no longer reachable by tapping from the tabs, an old address that stops redirecting, or a setting that leaves its page (a setting inside a sheet names the button that opens it, `opens`). When a page or setting moves, change its row in the same commit; never delete one without the owner's OK. The shared sheet (home base feature map, https://claude.ai/artifact/CcWE7yveCzQah2zyS2y7rz) holds the same list with where each moved in the December redesign; `FEATURE_MAP_OUT=<file> npm run test:map` writes which pages link to which.
