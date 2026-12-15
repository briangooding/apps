# apps

## Rule: one repo, one folder per app

This repo is the single home for everything built here. When making a new app, plugin or tool,
**create a new folder and name it first** (for example `wind-morph/`), then build inside it. Do not
create a new repository for it. The user works only through Claude, so fewer repos is simpler.

Each app is self-contained in its folder. Web apps are served by GitHub Pages from this repo. Plugins
get their own workflow in `.github/workflows/<name>.yml`, limited with `paths:` to that folder so one
app's build never runs for another.

After adding an app, add it to `README.md` (web apps in the first table, plugins under "Audio plugins").

## Standing rule: every change to a plugin ships as a new numbered version

Plugins get used inside the user's music projects. Changing one in place can break those projects
(a different plugin ID, renamed parameters or a changed saved-state format makes the host fail to load
or silently reset them). So when the user asks for a modification to a plugin:

- Do **not** edit the shipped version. Add the **next numbered variant** (Wind Morph 2, Wind Morph 3,
  Infinite Bow 2, ...), building on the previous one, unless the user says otherwise.
- Each variant has its own product name, plugin code, bundle ID and saved-state type, so the host sees it
  as a separate plugin and every older version keeps loading and sounding exactly as before.
- Older variants stay in the sources unchanged. Only test the newest one locally.
- CI builds, tests and ships only the newest variant, Windows only. Update the workflow and the
  HostCheck dependency when adding one.
- Document each version in its own section of that plugin's `README.md`.

The first version keeps its original name and IDs (Wind Morph keeps "Wind Morph" / `Wmp1`; Infinite Bow
keeps its current ones), so projects already using it are unaffected. Each plugin's folder has a
`CLAUDE.md` with the details. This is the same convention used in photo-to-frequency (Photo Freq 2, 3, ...).
