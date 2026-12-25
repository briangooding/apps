# apps

Run phone web apps, one folder per app, from a single repo

## Live
https://briangooding.github.io/apps/

## What it does

| Project | What it is | Live | Folder |
|---|---|---|---|
| Otto's Odd Jobs | Learn AI fundamentals, prompting, agents, automation and creative workflows by running a small odd-jobs business | https://briangooding.github.io/apps/ottos-odd-jobs/ | `ottos-odd-jobs/` |
| Investor Research | Research a company or market with AI agents that cite sources, weigh both sides and learn from an investor's feedback | https://briangooding.github.io/apps/investor-research/ | `investor-research/` |

**Why one repo:** a new app is just a new folder, so there's no repo to create and no Pages to turn on each time.

## How to use
Open an app's Live link in Safari, tap Share, then **Add to Home Screen**. Each folder installs as its own home-screen app and keeps its own settings and saved data on the phone.

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000/ (or http://localhost:8000/investor-research/ for one app).

## How it's built
One self-contained folder per app (plain HTML, CSS and JavaScript, no build step). The root `index.html` is the list of apps.

## Deploy
GitHub Pages serves `main` from the repo root. Pushing to `main` updates the live site.
