# stats.json, version 1

One JSON file with every number the site shows, written each night by WeOuttie's counting job. The TypeScript types are in [`src/stats.ts`](../src/stats.ts).

**Aggregates, plus a public contributor list.** No account id, email, place, single contribution or single dish appears. The one list of people is `leaders` (below): only people whose WeOuttie contributor profile is public, with the same handle, name, totals and neighbourhoods their public profile shows. Hiding the profile in the app takes them off it at the next nightly count. Cities show only with at least `minCityPlaces` places, and a city's contributor count is `null` below 3 people.

**What is left out.** Places and facts that came from sources whose terms forbid republishing are not counted.

## Fields

| Field | Meaning |
|---|---|
| `version` | `1` |
| `sample` | `true` only in the made-up file in this repo |
| `generatedAt` | When it was counted (ISO 8601) |
| `license` | `CC-BY-4.0` |
| `minCityPlaces` | A city needs at least this many places to be listed |
| `totals` | `places`, `menus`, `dishes` (dishes on menus read), `fixes` (applied), `contributors`, and `added30`: the same, added in the last 30 days |
| `evidence` | Confirmed dishes by source: `owner`, `menu`, `visitors` |
| `sources` | Places by origin: `[{ id, label, places }]` |
| `diets` | Per diet id: `{ confirmed, canBeMade, likely, places }`. `likely` is `null` for diets that are never guessed |
| `cities` | `[{ id, name, region, lat, lng, places, menus, contributors, added30, diets }]`, where `diets[id]` is `[confirmed, canBeMade, likely]` |
| `cells` | The map: `deg` is the cell size in degrees; each row is `[lat, lng, places, menus, diets?]` for the cell's south-west corner |
| `detail` | Optional. Finer cells for zoomed-in maps: `{ deg, tileDeg, tiles }`. Each id in `tiles` (e.g. `"40_-74"`, the tile's south-west corner) is a file at `detail/<id>.json` next to `stats.json` |
| `monthly` | `[{ month: "2026-01", confirmed, places, menus }]` |
| `leaders` | Optional. Up to 25 contributors with public profiles, best first: `[{ handle, name, score, totals: { menus, fixes, photos, reviews }, areas }]`. `score` weighs a menu 20, a fix 10, a photo or rating 5. `name` is first name and last initial; `areas` is up to 3 neighbourhood names. Each has a page at `https://weouttie.com/c/<handle>` |

## detail/&lt;tile&gt;.json

One file per 1-degree tile, written by the same nightly job before `stats.json`, so every tile `stats.json` lists exists.

| Field | Meaning |
|---|---|
| `version` | `1` |
| `generatedAt`, `license` | As in `stats.json` |
| `deg` | Cell size in degrees (`0.004`, about 450 m north-south) |
| `tileDeg` | Tile size in degrees (`1`) |
| `tile` | This tile's id |
| `rows` | Cells in the same shape as `cells.rows`: `[lat, lng, places, menus, diets?]`. A cell belongs to the tile that holds its centre |

The site loads only the tiles in view, once zoomed in past 24×, and shows them in place of the main cells from 40×.

## Dish groups

- **confirmed**: the menu marks the dish with the diet, or the owner says so in the WeOuttie business portal, or visitors agree.
- **canBeMade**: the owner says the kitchen can make the dish that way on request.
- **likely**: strong clues on the menu (for Sattvic: "no onion, no garlic", "Jain", "satvik" in the dish text). Only for diets marked `guessable` in the diet list.

A dish counts once per diet, in its strongest group.
