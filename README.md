# Oʻahu house hunt

Homes for rent on Oʻahu that come furnished or may do, with a map, drive times, area guides, beaches, hikes and Street View links.

## Refresh the listings

The site scans for new homes by itself every morning at about 6:15 in Hawaiʻi and adds each one with its price, size, photos, map position, walks and drive times. New homes keep a **New** badge for a week.

To scan right away, press **Refresh listings** on the site. The first time, it asks for a GitHub token so it knows you own this repository. The scan runs on GitHub and takes about a minute.

You can also open **Actions**, choose **Refresh listings and publish** and press **Run workflow**.

## What it reads

HiCentral (Honolulu Board of REALTORS), 49 local property managers, Corporate Housing by Owner and, with a key, Zillow. Sites that do not allow programs are linked at the bottom of the Homes page instead.

A home is added when it has 3 or more bedrooms, 2 or more full baths, more than 1,000 sq ft, a rent up to $7,000, parking, and a lease that is not short stays only. The rules are at the top of `lib/refresh.mjs`.

Homes listed as unfurnished stay out. Many ads do not say either way, so those are added and marked:

- **Furnished**: the ad says so.
- **Looks furnished**: the ad does not say, and its photos show furnished rooms.
- **Some furniture**: the photos show a few pieces.
- **Ask if furnished**: neither the ad nor the photos settle it. New homes start here.

A program cannot judge photos, so the answers are kept by hand in `data/looks.json`. Adding a home's number to `empty` there takes it off the site.

## Favorites

`data/picks.json` holds the homes chosen as favorites and the ones passed on. They are the starting point on every device. Pressing a heart or passing on a home changes it in that browser only. Favorites stay on the site even when their ad breaks a rule, with a red label that says why.

## Keep Zillow up to date

Add a repository secret named `FIRECRAWL_API_KEY` under **Settings, Secrets and variables, Actions**. Each scan then uses about 10 Firecrawl credits, plus 5 for each new home and about 120 every two weeks for the homes found by hand. That comes to roughly 600 a month. Without it, the Zillow homes stay as they were last read.

## Run it on your own PC

Install [Node.js](https://nodejs.org) 24 or newer and double-click `Start.bat`. This version keeps its own listings, favorites and notes on your PC.

## Where things are

| Folder | What it holds |
|---|---|
| `public` | The page |
| `lib` | Reads the listing sites, ranks homes and works out walks and drives |
| `data` | Area guides, places and drive times |
| `site-data` | Listings shown on the hosted site |
| `tools` | The refresh and build steps GitHub runs |

## Credits

Maps and places: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Map code: [Leaflet](https://leafletjs.com), BSD 2-Clause. Font: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1. Area photos: Wikimedia Commons, credited on each page and in `data/photos.json`. Listing photos load from the listing sites and belong to their owners.
