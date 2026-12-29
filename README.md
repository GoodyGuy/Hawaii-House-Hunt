# Oʻahu house hunt

Homes for rent on Oʻahu, furnished or not, each with one monthly price that includes an estimate for furniture. There is also a furniture guide, a map, drive times, area guides, beaches, hikes and Street View links.

## Refresh the listings

Nothing runs on a schedule. To scan for new homes, press **Refresh listings** on the site. Each one is added with its price, size, photos, map position, walks and drive times, and keeps a **New** badge for a week. The first time, it asks for a GitHub token so it knows you own this repository. The scan runs on GitHub and takes about a minute.

You can also open **Actions**, choose **Refresh listings and publish** and press **Run workflow**.

## What it reads

HiCentral (Honolulu Board of REALTORS), 49 local property managers, Corporate Housing by Owner and, with a key, Zillow. Sites that do not allow programs are linked at the bottom of the Homes page instead.

A home is added when it has 3 or more bedrooms, 2 or more full baths, more than 1,000 sq ft, a rent up to $7,000, parking, and a lease that is not short stays only. The rules are at the top of `lib/refresh.mjs`.

## Furniture in the price

Every price is the rent plus what furniture is likely to cost a month:

| Label | What it means | What is added |
|---|---|---|
| Furnished | The ad says so | Nothing |
| Looks furnished | The ad does not say, and its photos show furnished rooms | Nothing |
| Some furniture | The photos show a few pieces | Half the estimate |
| Unfurnished | The ad says so, or its photos show empty rooms | The full estimate |
| Ask if furnished | Neither settles it. New homes start here | The full estimate |

The estimate depends on the number of bedrooms and on the plan picked on the Furniture page: rent everything, buy everything, or a mix chosen room by room. Plates, pots, bedding, towels, delivery and tax are counted. Prices, shops and rental companies are in `data/furniture.json`, and the sums are in `public/js/cost.js`. They are estimates, so get a quote before you decide.

A program cannot judge photos, so those answers are kept by hand in `data/looks.json`. Adding a home's number to `out` there, with a reason, takes it off the site.

## Favorites

`data/picks.json` holds the homes chosen as favorites and the ones passed on. They are the starting point on every device. Pressing a heart or passing on a home changes it in that browser only. Favorites stay on the site even when their ad breaks a rule, with a red label that says why.

## Keep Zillow up to date

Add a repository secret named `FIRECRAWL_API_KEY` under **Settings, Secrets and variables, Actions**. Each scan then uses about 50 Firecrawl credits, plus 5 for each new home it opens, up to 12 homes at a time. Homes it has not opened yet show only what the search results say, and their details say so. Without it, the Zillow homes stay as they were last read.

## Run it on your own PC

Install [Node.js](https://nodejs.org) 24 or newer and double-click `Start.bat`. This version keeps its own listings, favorites and notes on your PC.

## Where things are

| Folder | What it holds |
|---|---|
| `public` | The page |
| `lib` | Reads the listing sites, ranks homes and works out walks and drives |
| `data` | Area guides, places, drive times and furniture prices |
| `site-data` | Listings shown on the hosted site |
| `tools` | The refresh and build steps GitHub runs |

## Credits

Maps and places: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Map code: [Leaflet](https://leafletjs.com), BSD 2-Clause. Font: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1. Area photos: Wikimedia Commons, credited on each page and in `data/photos.json`. Listing photos load from the listing sites and belong to their owners.
