# apps

## Rule: one repo, one folder per app

This repo is the single home for everything built here. When making a new app, plugin or tool,
**create a new folder and name it first** (for example `wind-morph/`), then build inside it. Do not
create a new repository for it. The user works only through Claude, so fewer repos is simpler.

Each app is self-contained in its folder. Web apps are served by GitHub Pages from this repo. Plugins
get their own workflow in `.github/workflows/<name>.yml`, limited with `paths:` to that folder so one
app's build never runs for another.

After adding an app, add it to `README.md` (web apps in the first table, plugins under "Audio plugins").
