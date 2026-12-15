# apps

## Rule: every new app gets its own repo

When making a new app, plugin or tool, **create a new folder and name it first**, then make it its own
repository. Do not add new apps as subfolders of this repo. `apps` is meant to be just a directory
that holds repos, not a place where app code lives.

Layout: each app's repo is cloned into its own folder inside this one (`apps/<name>/`), so everything
lives under the `apps` directory. `.gitignore` here lists those folders (add `/<name>/` for each new
one), so the `apps` repo never tracks their contents and each keeps its own git history. Don't use
submodules; they would tie the repos together again.

Why: a separate repo gives each app its own history, CI and releases, and keeps one app's builds from
touching another's. (Wind Morph started as a folder here and had to be moved out.)

Existing apps (`fixfirst-track/`, `infinite-bow/`, `index.html`) were built before this rule and stay
put until the user asks to move them.
