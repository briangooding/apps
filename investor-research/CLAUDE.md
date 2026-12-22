# investor-research

1. Agent prompts live in `agents.js`. Keep `CORE` ahead of learned rules, and never let feedback remove a risk or skip a source.
2. Text from the web or a model is only ever added as text (`h()` in `app.js`), never as HTML. Keep the Content-Security-Policy in `index.html`.
3. Current Claude models reject forced tool use, so collectors are asked, then reminded once, to call `submit_findings`.
4. Model names and prices are in `claude.js`. Check them against the Claude docs when changing models.
5. Run `npm test` before pushing. The sample in `demo.js` must stay clearly labeled as made up.
6. README headings follow the standard in the repo's root `CLAUDE.md`.
7. Keep a short last field on every list item in a schema (`list()` adds `n`). Models after Claude 5.5 can cut lists short without it, and can stop with `schema_enforcement_failed`.
8. Investor notes go to the thinking agents only, never to collectors, and are never evidence.
9. Reports saved by older versions must still open: guard new report fields, and only ever add IndexedDB stores.
