# Contributing to the site

Thanks for helping. This repo is the website only. To add or fix data (menus, places, diets), use [weouttie.com/contribute](https://weouttie.com/contribute) or the [data repo's issue forms](https://github.com/weouttie/project-safe-meal/issues/new/choose).

## Good things to work on

- A new map style (the colours live in `src/map.ts` and `src/styles.css`).
- A new chart or view of `stats.json`, for example the dishes for one diet across cities.
- Translations.
- Accessibility: keyboard use of the map, screen-reader text, contrast.
- Speed on slow phones.

Issues labelled `good first issue` are a gentle start.

## How

1. Fork, branch, `npm install`, `npm run dev`.
2. Keep `npm run typecheck`, `npm test` and `npm run build` passing. CI runs them on every pull request.
3. Open a pull request saying what changed and why, with a screenshot for anything visual.

## Rules that keep the site safe and honest

- **No new network calls.** The site loads only its own files and Google Fonts. The Content-Security-Policy in `index.html` enforces this; don't loosen it. No analytics, trackers, ads or third-party scripts.
- **No accounts, forms that send data, or keys.** Anything that writes goes through weouttie.com.
- **Text only from data.** Build elements with `textContent` (see `el()` in `src/main.ts`), never `innerHTML` with data.
- **Never present a number as a safety claim.** Say "dishes confirmed vegan", never "safe for vegans". Never show a likely count for a diet whose `guessable` is false.
- **New dependencies need a reason.** Fewer is better.
- **Design.** Navy and cream, Newsreader for titles, Plus Jakarta Sans for text, JetBrains Mono for numbers. Touch targets at least 44px. Respect reduced motion.

A maintainer reviews every pull request. Only merged code is ever deployed, and forks never deploy.

By contributing you agree your code is released under the MIT license.
