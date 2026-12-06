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

Upload the `dist/` folder to any static host (Netlify, Cloudflare Pages, GitHub Pages, S3). Build command `npm run build`, publish directory `dist`. The app is one page, so no redirect rules are required.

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
