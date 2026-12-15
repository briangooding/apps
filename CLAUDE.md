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

## README standard (all repos)

Every README in every repo uses these headings, in this order. A section that doesn't apply says `N/A`
(with a short reason if useful); never delete a heading. Use "Live" (not "Open") for any label that
links to a published page.

```
# <Name>
<One sentence: what it is and who it's for.>
## Live            <- the published URL, or "N/A: <why>"
## What it does    <- short bullets; for multi-project repos a table: Project | What it is | Live | Folder
## How to use
## Run locally     <- exact command, or "N/A"
## How it's built
## Deploy          <- e.g. GitHub Pages from `main`, or the Actions build
```

Every app folder gets its own README in this format. Put this same rule in each repo's `CLAUDE.md`.
