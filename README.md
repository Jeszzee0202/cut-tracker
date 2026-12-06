# Cut Tracker

Mobile-first tracker for Jesse's cut: training and rest-day macros, morning weigh-ins, the 7-day average, health logs, and CrossFit Excel workouts. It is a static app. Everything stays in `localStorage` on the phone.

## Run

```bash
npm install
npm test
npm run dev
```

Open the dev server on your machine, then use a phone-width window or your phone on the same network. Production build:

```bash
npm run build
npm run preview
```

`npm run build` reparses `data/sugarwod` into `src/data/sugarwod.json`, redraws the icons, and writes `dist/`.

## Deploy

GitHub Pages is set up in `.github/workflows/pages.yml`. Push `main` to a public GitHub repo named `cut-tracker`, then enable Pages with the GitHub Actions source. The site is served at `https://<user>.github.io/cut-tracker/`.

The same build also publishes a fresh app at `https://<user>.github.io/cut-tracker/start/`. It is the same code with `vite build --mode fresh`. That copy has its own manifest, service worker, and `macro-tracker-v1` storage key, and it does not include the SugarWOD history. `npm run build:pages` writes both into `dist/`.

Any other static host works too. Build command `npm run build`, publish directory `dist`. Asset URLs are relative, so the folder can live at a domain root or a subpath.

The service worker and home-screen install need HTTPS. On iPhone, open the site in Safari, tap Share, then Add to Home Screen. The first visit caches the app so later opens work offline.

## Data

- Targets default to 2,850 kcal on training days and 2,400 on rest days. Change them in Settings.
- Quick-add foods use the usual plates. Custom foods can be saved as new quick-adds. Calories are `4P + 4C + 9F`.
- The 7-day average is the check-in number. Goal weight starts at 225 lb.
- SugarWOD history loads on the first launch. After an erase, use Load SugarWOD history. Imports match on result id, so they do not duplicate.
- Apple Health cannot be read directly from a website. Export from Health → profile → Export All Health Data, then import the zip or `export.xml` in Settings. Parsing happens on the phone. The default window is the last 90 days. Manual entries are left alone.
- Export JSON downloads a full backup. Import JSON replaces what is on the phone.

## Sources

Workout logs can be tagged CrossFit Excel (SugarWOD), CrossFit.com WOD, Home program, HYROX, or Other. The CrossFit.com button opens [the daily WOD](https://www.crossfit.com/wod) in a new tab so it can be copied in. The app does not fetch that page.
