# apps

## Rule: one repo, one folder per app

This repo is the single home for everything built here. When making a new app, plugin or tool,
**create a new folder and name it first** (for example `fixfirst-track/`), then build inside it. Do not
create a new repository for it. The user works only through Claude, so fewer repos is simpler.

Each app is self-contained in its folder. Web apps are served by GitHub Pages from this repo. 

After adding an app, add it to the table in `README.md`.

## Plugins live elsewhere

Audio plugins and audio tools (Infinite Bow, Wind Morph, Photo Freq, ...) are built in the `audio` repo
(https://github.com/briangooding/audio), not here. Their standing rule (every plugin change ships as a new
numbered version) is in that repo's `CLAUDE.md`.
