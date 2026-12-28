# Oʻahu house hunt

Furnished homes for rent on Oʻahu, with a map, drive times, area guides, beaches, hikes and Street View links.

## Refresh the listings

The site scans for new homes by itself every morning at about 6:15 in Hawaiʻi and adds each one with its price, size, photos, map position, walks and drive times. New homes keep a **New** badge for a week.

To scan right away, press **Refresh listings** on the site. The first time, it asks for a GitHub token so it knows you own this repository. The scan runs on GitHub and takes about a minute.

You can also open **Actions**, choose **Refresh listings and publish** and press **Run workflow**.

## Keep Zillow up to date

Add a repository secret named `FIRECRAWL_API_KEY` under **Settings, Secrets and variables, Actions**. Each scan then uses about 10 Firecrawl credits, so the daily scan uses about 300 a month. Without it, the Zillow homes stay as they were last read.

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
