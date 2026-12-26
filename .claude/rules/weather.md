---
paths:
  - 'src/lib/features/weather/**'
  - 'src/routes/*app*/weather/**'
  - 'src/lib/features/today/TodayWeather.svelte'
  - 'src/routes/*app*/plans/**/weather/**'
---

# The forecast

- Open-Meteo (free for non-commercial use, no key, CC BY 4.0: credit it, linked, wherever the forecast is read in full). Only home base's server talks to it, with a place rounded to two decimals (`roughly`, about a kilometre) and the home's time zone; answers are kept 10 minutes on the Worker and in Cloudflare's cache (`cf.cacheTtl`, so call it with the global `fetch`, not SvelteKit's). Never ask a phone for its location.
- Where: `households.weather_place/latitude/longitude` (migration `20261212000000_home_weather.sql`, owners pick it in Home settings › Weather), else the city in the home's time zone (`cityInZone`, looked up once a day).
- Today: `TodayWeather.svelte` beside the month asks `/weather` after the page is drawn (never part of the Today screen's data, so it can't slow it), keeps a copy in localStorage (`hb-weather:<home>`, fresh 10 minutes, shown up to 3 hours), fades in only on first arrival, and tapping shows `dayLine` under the date. Sample mode uses `sampleForecast`/`SAMPLE_MATCHES`, never the network.
- Under the date, only when it matters (`headsUpFrom`, from the rest of today's hours): storms, then snow, then rain ("Rain from 5pm", "Rain until 11am"), then a hot day (35° and up), then gusts of 60 km/h and up. Nothing on an ordinary day; most days should show nothing.
- Kept deliberately subtle: no icons, no cards, the month's own size and colour. Anything louder is a design decision, not a tweak.
