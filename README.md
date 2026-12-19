# Agency OS

A one-page dashboard for running a small web design studio: find local businesses, research them, build a free preview site, contact them yourself, and track every payment.

- **Research first.** A site can't be built until the website check and the fact check are done.
- **No invented reviews or stats.** Facts that were not found stay off the site.
- **Four different layouts.** Picked by trade and business ID, and two previews in a row never match unless you choose that.
- **Free preview first.** A `.com` is only bought after the setup payment.

## Privacy

Clients, payments and keys are saved only in your own browser and are not part of this repo. Do not commit backups or CSV exports.

## Optional: local business lookup

`local/lookup.py` downloads one region of OpenStreetMap, keeps only the trades this app uses in a small SQLite database, and answers searches at `http://127.0.0.1:8787`. It needs Python 3.9 or newer, with no Docker and no API key. Only this app's page can call it from a browser.

```
python3 local/lookup.py check     # memory, disk and download size
python3 local/lookup.py setup     # Texas by default, or --region north-america/us/ohio
python3 local/lookup.py start
python3 local/lookup.py test --city "Austin, TX" --trade roofing
python3 local/lookup.py status    # health and disk usage
python3 local/lookup.py stop
```

Then put `http://127.0.0.1:8787` in **Settings > Local Endpoint URL**, in a browser on the same computer. The data is stored outside this repo. Run `setup` again to refresh it.

Without it, the app can try one search at a time on the shared public OpenStreetMap servers. That is for testing only.

OpenStreetMap misses many small businesses, and a missing website there does not mean they have none. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Files

| File | What it does |
|---|---|
| `index.html` | Layout and styles |
| `js/app.js` | Board, search, research, contact |
| `js/template.js` | Builds the client website in one of four layouts |
| `js/data.js` | Trade names, colors and photos |
| `local/lookup.py` | Optional local lookup, not published with the page |

Every push to `main` deploys through `.github/workflows/pages.yml`. To run it locally, open `index.html`.

## Automatic runs

A scheduled Claude task finds Texas businesses without a website, checks the facts and publishes a sample site. It can only publish through `auto/publish.js`, which refuses repeats, missing proof, risky claims and more than 3 businesses a day. The app reads the resulting list from the `site-previews` repo each time it opens. Nobody is ever contacted automatically.
