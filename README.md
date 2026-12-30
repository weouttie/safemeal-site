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
| `/data/stats.json` | Every number on the page, counted each night. Aggregates only: no person, account or single contribution is in it. [Format](docs/stats-format.md). | WeOuttie's nightly job |
| `public/data/land-dots.json` | The dim land dots | `npm run land-dots` (from [us-atlas](https://github.com/topojson/us-atlas), ISC, US Census Bureau boundaries) |
| `public/data/diets.json` | The diet list | Copied from the data repo's `vocab/diets.json` |

Adding data happens on WeOuttie: the site's "Add data" buttons open `weouttie.com/contribute`, where you sign in, send a menu or a fix, get your contributor ID and see what happened to everything you sent. You can also [open a GitHub issue](https://github.com/weouttie/project-safe-meal/issues/new/choose) on the data repo.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173, with made-up sample numbers
npm test
npm run build
```

In development the site uses `public/data/sample-stats.json`: made-up numbers in the real format, with a banner saying so. Regenerate it with `npm run sample-stats`. A production build reads `/data/stats.json`; to preview a build with the sample, run `VITE_STATS_URL=/data/sample-stats.json npm run build && npm run preview`.

## Hosting

AWS Amplify Hosting builds the `main` branch ([amplify.yml](amplify.yml)) and sends the security headers in [customHttp.yml](customHttp.yml). `/data/stats.json` is served from the nightly counting job's storage through a rewrite on the hosting side. Pull requests and forks are never deployed.

## Contributing

Map styles, charts, translations, accessibility fixes and new ways to show the data are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: [MIT](LICENSE). The data shown is Project Safe Meal data under [CC BY 4.0](https://github.com/weouttie/project-safe-meal/blob/main/LICENSE-DATA): credit "Project Safe Meal contributors".

Contact: [hello@weouttie.com](mailto:hello@weouttie.com)
