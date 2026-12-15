# apps

Run phone web apps and an iPhone camera app, one folder per app, from a single repo

## Live
https://briangooding.github.io/apps/

## What it does

| Project | What it is | Live | Folder |
|---|---|---|---|
| FixFirst Track | Daily FixFirst plan (Build, FixFirst, Document) with a phone version of every laptop step | https://briangooding.github.io/apps/fixfirst-track/ | `fixfirst-track/` |
| Street Finder | iPhone camera app (RAW, Face ID-protected photos); the live link is its info page | https://briangooding.github.io/apps/street-finder/docs/ | `street-finder/` |

**Why one repo:** a new app is just a new folder, so there's no repo to create and no Pages to turn on each time.

## How to use
Open an app's Live link in Safari, tap Share, then **Add to Home Screen**. Each folder installs as its own home-screen app and keeps its own settings and saved data on the phone.

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000/ (or http://localhost:8000/fixfirst-track/ for one app).

## How it's built
One self-contained folder per app (plain HTML, CSS and JavaScript, no build step), except Street Finder, which is a native iOS app with a small web page in `docs/`. The root `index.html` is the list of apps.

## Deploy
GitHub Pages serves `main` from the repo root. Pushing to `main` updates the live site.
