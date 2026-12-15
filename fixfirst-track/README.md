# FixFirst Track

Daily FixFirst plan (Build, FixFirst, Document) for Dec 14, 2026 to Jan 9, 2027, with a phone version of every laptop step.

## Live
https://briangooding.github.io/apps/fixfirst-track/

## What it does
- Shows each day's steps, marked as phone ("p") or laptop ("l")
- Gives every laptop step a phone version you can do now, so the laptop step goes faster later
- Light and dark themes

## How to use
Open the Live link in Safari, tap Share, then **Add to Home Screen**. It then opens full screen and keeps your progress on the phone.

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000/fixfirst-track/ (run it from the repo root).

## How it's built
`index.html` is the app, `plan.js` holds the plan data (step format is described at the top of that file), `sw.js` is the offline service worker and `manifest.webmanifest` makes it installable.

## Deploy
Part of the `apps` repo. GitHub Pages serves `main`, so pushing to `main` updates it.
