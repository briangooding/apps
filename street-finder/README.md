# Street Finder

iPhone camera app for street photography: RAW capture and a Face ID-protected private photo folder.

## Live
N/A: it's a native iOS app, so it isn't hosted. Its info page is https://briangooding.github.io/apps/street-finder/docs/

## What it does
- ProRAW / RAW (DNG), HEIF and JPEG capture, with size and quality choice
- Black-screen shooting
- Volume-button shutter
- Photos kept in a private in-app folder behind Face ID

## How to use
Install the .ipa with Sideloadly and a free Apple ID. Re-sign every 7 days without deleting the app.

## Run locally
N/A

## How it's built
Native SwiftUI app: source in `Sources/`, app settings in `Support/`, project definition in `project.yml`. `docs/` is the web info page.

## Deploy
GitHub Actions builds it on every push to `main`. Download the StreetFinder-ipa artifact from the latest run in the Actions tab.
