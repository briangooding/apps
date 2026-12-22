# Investor Research

Research a company or market with AI agents that cite sources, weigh both sides and learn from an investor's feedback

## Live
https://briangooding.github.io/apps/investor-research/

## What it does

- **Quick question or comparison:** answers a question, sets up to 5 options side by side, and lays the answer out in the format the investor chooses or describes

- **Full report:** takes a company, an industry or a place, plus the decision the investor is making

- **Then and now:** tracks key figures over 1 to 10 years, with charts and earlier cases that looked similar

- **Next to the alternatives:** the same measures for each option in one table, with a warning when dates differ by over a year

- **Remembers commentary:** notes on any point are kept, and later research on the same names says whether the evidence backs them

- **Follow-up questions** on any finished report, with or without a new search

- Sends a team of agents to collect sourced facts, fill gaps, and write a case for and a case against

- Asks for Helpful / Not helpful ratings, then turns them into rules the investor approves

- Uses those rules in every later run, and can update the current report right away

- Exports to Excel (one sheet for each part of the report, with real numbers and source links), PDF (print), Markdown and CSV

### The agents

| Agent | Job | Why it is separate |
|---|---|---|
| Planner | Splits the brief into research areas | One area always looks for reasons not to invest |
| Collector (several) | Searches the web and records dated facts with links | Narrow tasks give better searches |
| Gap finder | Finds holes and contradictions, sends collectors out again | The first pass always misses something |
| Analyst | Digests the facts into a decision brief | It can only use collected facts, not memory |
| Skeptic | Checks the draft against its sources | The writer should not grade its own work |
| Writer | Answers questions and lays out facts in the investor's own format | Changing the layout should not change the analysis |
| Coach | Turns ratings into rules, asks a question if a rating is vague | Feedback only helps if later runs use it |

### Safeguards

1. **Code checks the links.** A fact is dropped if its link was not in the search results. A point is dropped if it cites no collected fact. This proves the page exists in the results, not that the agent read it correctly, so open the source before relying on a figure.

2. **Feedback cannot hide bad news.** Fixed rules outrank learned ones. Otherwise ratings would slowly train the app to agree with the investor.

3. **No buy, sell or hold calls.** The app lays out evidence; the decision stays with the investor.

4. **Figures are checked by code.** History points and comparison figures are removed if the cited fact does not contain that number. In written answers, such figures are marked as worked out by the agent.

5. **Notes are opinion, not evidence.** Collectors never see them, so they cannot steer what gets found. The other agents may use them to decide what to look at, but may not cite them.

6. **Quick answers skip the Skeptic.** They are faster and cheaper, and the app says so on each one.

7. **Spending limit per run.** No new step starts once the limit is reached. A step already running can go slightly over.

## How to use

1. Open the Live link and press **Try the free sample**. It uses a made-up company and needs no key.

2. For real research, open **Settings** and paste a key from the [Claude Console](https://platform.claude.com/settings/keys). Research is billed to that account.

3. Open **New**. Stay on **Quick answer** for a fast answer, or choose **Full report** before a big decision. Start small to see what a run costs. Extra settings, including the spending limit, are under **More options**.

4. Keep the page open while it runs. If it stops, press **Continue**; finished steps are not repeated.

5. Press **Rate or note** under any point, rate it, open **Teach the agents**, press **Send my ratings to the Coach**, then **Keep** the rules you agree with.

6. Press **Rate or note**, then **Add note**, to record your own view. See and edit notes, formats and rules under **Memory**.

7. Press **Download Excel** under **Take it with you** to get the analysis as a workbook. A single table has its own **Download table (Excel)** button. Charts are not included in the workbook.

Reports, notes, formats, rules and settings stay in the browser. Use **Settings > Download backup** to keep a copy.

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000/investor-research/ (run it from the repo root).

Tests (Node 22 or later, nothing to install):
```bash
cd investor-research && npm test
```

## How it's built
Plain HTML, CSS and JavaScript with no build step, calling the Claude API directly from the browser.

| File | What it holds |
|---|---|
| `agents.js` | Each agent's instructions, output format, and how learned rules are added |
| `engine.js` | The order the agents run in, the link checks, saving and resuming |
| `claude.js` | API calls, streaming, retries and cost counting |
| `chart.js` | The history charts |
| `demo.js` | The free sample |
| `app.js`, `styles.css` | The screens |
| `store.js`, `export.js` | Browser storage, Markdown, CSV and Excel exports |
| `xlsx.js` | Writes the Excel file, with no library |

The API key is kept for the open tab unless **Remember it on this device** is ticked. Every app on `briangooding.github.io` shares browser storage, so any app added there could read a remembered key. Only add code you trust.

## Deploy
Part of the `apps` repo. GitHub Pages serves `main`, so pushing to `main` updates it.
