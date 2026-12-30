# safemeal.weouttie.com

The numbers site for [Project Safe Meal](https://github.com/weouttie/project-safe-meal): a dot map you can zoom, lit by places, menus or any diet, and the counts behind it, by city.

> **Nothing here is guaranteed.** The site shows facts and how many people confirmed them, never safety certifications. Always tell the restaurant about an allergy.

## What it shows

- **The map.** Dim dots are land, lit dots are places with data. Pick a layer (places, menus, or any diet on the [open diet list](https://github.com/weouttie/project-safe-meal/tree/main/vocab)) and the map re-lights.
- **Dishes, not restaurants.** For a diet, each city shows three numbers:
  - **confirmed**: the menu or the owner says the dish is that diet;
  - **can be made**: the owner says the kitchen can make it that way on request;
  - **likely**: strong clues on the menu, and only for diets that may be guessed. Allergens, halal, kosher and Jain are never guessed.
- **Totals, growth, sources** and how dishes were confirmed.

## How it works

The site is **read-only**. It has no accounts, no sign-up, no keys, and no server code. It loads three files:

| File | What | Made by |
|---|---|---|
| [`stats.json`](https://d2noutd99sicw7.cloudfront.net/stats.json) | Every number on the page, counted each night. Aggregates only: no person, account or single contribution is in it. [Format](docs/stats-format.md). | WeOuttie's nightly job |
| `public/data/land-dots.json` | The dim land dots, all 50 states | `npm run land-dots` (from [us-atlas](https://github.com/topojson/us-atlas), ISC, US Census Bureau boundaries) |
| `public/data/outline.json` | US land, coasts and state lines, and the Canada and Mexico borders that fade out near the US | `npm run outline` (from us-atlas and [world-atlas](https://github.com/topojson/world-atlas), ISC, US Census Bureau and Natural Earth boundaries) |
| `public/data/diets.json` | The diet list | Copied from the data repo's `vocab/diets.json` |

Adding data happens on WeOuttie: the site's "Add data" buttons open `weouttie.com/contribute`, where you sign in, send a menu or a fix, get your contributor ID and see what happened to everything you sent. You can also [open a GitHub issue](https://github.com/weouttie/project-safe-meal/issues/new/choose) on the data repo.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173, with made-up sample numbers
npm test
npm run build
```

In development the site uses `public/data/sample-stats.json`: made-up numbers in the real format, with a banner saying so. Regenerate it with `npm run sample-stats`. A production build reads the live file from the data CDN; to preview a build with the sample, run `VITE_STATS_URL=/data/sample-stats.json npm run build && npm run preview`.

## Hosting

AWS Amplify (Gen 3) builds the `main` branch. Pull requests and forks are never deployed. The live numbers are fetched straight from the nightly job's CDN (it sends `Access-Control-Allow-Origin: *`; the file holds public totals only), and the page's Content-Security-Policy allows that one host. Gen 3 cannot set response headers for a plain static site, so the security policy lives in a `<meta>` tag in [index.html](index.html).

## Contributing

Map styles, charts, translations, accessibility fixes and new ways to show the data are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: [MIT](LICENSE). The data shown is Project Safe Meal data under [CC BY 4.0](https://github.com/weouttie/project-safe-meal/blob/main/LICENSE-DATA): credit "Project Safe Meal contributors".

Contact: [hello@weouttie.com](mailto:hello@weouttie.com)
