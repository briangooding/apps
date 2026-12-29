# Otto's Odd Jobs

Learn AI fundamentals, prompting, agents, automation and creative workflows by running a small odd-jobs business

## Live
https://briangooding.github.io/apps/ottos-odd-jobs/

## What it does

- **20 jobs in five skills:** AI fundamentals, prompt engineering, agents, automating tasks and creative workflow

- **Each job is a short lesson, then three tasks:** build a prompt, order the steps, sort jobs, spot a made-up fact, or pick an answer

- **Ordering tasks are taught first:** a page explains what each part does, shows the same idea in everyday life with a reason for every step, then asks. The answer gives the reasons too

- **A fresh deal each game:** client names, amounts and sample text change when someone starts over

- **Money comes from mastery:** good work gets paid, and every skill he has learned earns a little each day

- **Repeat visits:** clients come back after 1, 3, 7 and 21 days with new questions, because recalling something after a gap makes it stick

- **Real jobs:** one per skill, done in your own AI tool and checked against a short list

- **A shop that grows:** folding table, market stall, garage, corner shop, studio building, plus a cat

- **Progress record:** mastery per skill, accuracy, days in a row, weak spots and the shop's books

## How to use

1. Open the Live link, put a name on the sign and take the first job.

2. Do one job at a time. A wrong answer gets a hint and a second try at half pay.

3. Solve every task, or score 60% or more, to get paid. A failed first job can be redone for full pay. A failed repeat visit pays nothing, and the client returns the next day.

4. Come back when the shop says a client is waiting. Only repeat visits raise mastery, so extra practice is unpaid.

5. When a skill's four jobs are done, open its **Real job**.

6. Spend cash under **Upgrades**. Bigger premises raise the pay for every job.

On a phone, tap Share, then **Add to Home Screen**. It also works offline after the first visit.

The game is saved only in the browser. Use **Settings > Download backup** to keep a copy or move to another device.

Each save carries a seal, so a backup with edited cash is refused. This stops casual cheating only: the game runs entirely in the browser and its code is public.

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000/ottos-odd-jobs/ (run it from the repo root).

Tests (Node 22 or later, nothing to install):
```bash
cd ottos-odd-jobs && npm test
```

## How it's built
Plain HTML, CSS and JavaScript with no build step, no account and no AI calls, so it is free to play.

| File | What it holds |
|---|---|
| `content.js` | Every lesson, task and real job, plus the teaching page for each ordering task (`LEARN`). Edit this to change what is taught |
| `game.js` | The rules: marking, pay, mastery, repeat visits, upgrades |
| `scene.js` | The street and Otto, drawn in SVG |
| `app.js`, `styles.css` | The screens |
| `sw.js` | Offline copy |
| `fonts/` | Bungee and Atkinson Hyperlegible, with their licenses |

Every change gets a new version number. Update it in `app.js`, `package.json` and `sw.js`; Settings shows it.

If you add a file, add it to the list in `sw.js` too, so it is there offline.

## Deploy
Part of the `apps` repo. GitHub Pages serves `main`, so pushing to `main` updates it.
