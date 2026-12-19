# Local Web Agency OS

A one-page dashboard for running a small web design studio: find local businesses, research them, build a free preview site, and track every payment.

- **Research first.** A site can't be generated until the website check and the fact check are done.
- **No invented reviews or stats.** Facts that were not found stay off the site.
- **Free preview first.** A `.com` is only bought after the setup payment.

## Privacy

There is no server. Clients, payments and keys are saved in your own browser and are not part of this repo. Do not commit backups or CSV exports.

## Files

| File | What it does |
|---|---|
| `index.html` | Layout and styles |
| `js/app.js` | Pipeline, money, research, outreach |
| `js/template.js` | Builds the client website |
| `js/data.js` | Trade wording, photos and made-up demo clients |
| `webhook/twilio-function.js` | Optional, not published with the page |

Every push to `main` deploys through `.github/workflows/pages.yml`. To run it locally, open `index.html`.
