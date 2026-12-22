# The full site, stored

On 23 December 2026 the public site was cut down to **Players**, **On/Off** and a short **About**. Everything else is kept here:

- Home (leaders, projected standings, risers and fallers)
- Compare
- Contracts
- Standings
- Teams and team pages
- The full player pages (Factors, Behind the numbers, Contract, Trend)
- The long About page

## See it

Open `data/full-site/index.html` on this computer. The nightly update rebuilds it with that day's numbers. It isn't published.

## Bring a page back

- **One page:** copy its section from `app.js` here into `site/app.js`, add it to `route()`, and add its link in `site/index.html`. The styles are still in `site/styles.css`. If it needs numbers the public site no longer carries, add the fields to `show` (or `wins = wins_site_data(WN)`) in `R/10_build_site.R`.
- **Everything:** copy the files here over `site/`, and write the full data to `docs/data.js` in `R/10_build_site.R`. The git tag `full-site` marks the last commit with the full site live.
