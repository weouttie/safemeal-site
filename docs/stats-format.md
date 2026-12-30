# stats.json, version 1

One JSON file with every number the site shows, written each night by WeOuttie's counting job. The TypeScript types are in [`src/stats.ts`](../src/stats.ts).

**Only aggregates.** No person, account, contribution or single dish appears. Cities show only with at least `minCityPlaces` places, and a city's contributor count is `null` below 3 people.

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
| `monthly` | `[{ month: "2026-01", confirmed, places, menus }]` |

## Dish groups

- **confirmed**: the menu marks the dish with the diet, or the owner says so in the WeOuttie business portal, or visitors agree.
- **canBeMade**: the owner says the kitchen can make the dish that way on request.
- **likely**: strong clues on the menu (for Sattvic: "no onion, no garlic", "Jain", "satvik" in the dish text). Only for diets marked `guessable` in the diet list.

A dish counts once per diet, in its strongest group.
