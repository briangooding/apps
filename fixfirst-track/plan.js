// FixFirst track plan, Dec 14, 2026 to Jan 9, 2027.
// Step format: [where, text, why, phoneVersion, phoneWhy]
// where: "p" = works on the phone, "l" = needs the laptop (WSL, Shopify CLI, n8n in Docker).
// Laptop steps carry a phone version you can do now, so the laptop step goes faster later.

const LINKS = {
  daily: "https://claude.ai/artifact/WLLrGoSeBmno5Z7F5RXPox",
  course: "https://claude.ai/artifact/FQkK8Sq9HSUKFYG1VJg2uc",
  calendar: "https://claude.ai/artifact/YG4H6yRKmEEmQiXgjQ7aU9",
  snags: "https://claude.ai/artifact/8rXmbEVMTp4XuFAC7CsGvK",
  prospects: "https://claude.ai/artifact/XTaL9WnFgwrkR6q8xff7UF",
  emails: "https://claude.ai/artifact/J8jfFKb13ECYGv7K2cNmNa",
  reliefband: "https://claude.ai/artifact/P6GXL2WLRQ9kdbApisycHj",
  chargit: "https://claude.ai/artifact/VCNo3xx34ajLbKnjkGZfmY"
};

const READ_WHY = "Why: reading the steps on your phone first means the laptop time goes to doing, not reading.";

function build(topic, alt, altWhy, q, a) {
  return { k: "build", name: "Build", time: "09:30", len: "30 min", sub: "n8n · " + topic, link: LINKS.daily,
    steps: [
      ["p", "Open today’s Build lesson in your Daily Lessons doc and read it through once.", READ_WHY],
      ["l", "Do the lesson’s hands-on steps in n8n: " + topic + ".", "Why: n8n runs in Docker on your laptop, so the building itself waits for the laptop.", alt, altWhy]
    ], q: q, a: a };
}
function doc(topic, alt, altWhy, q, a, allPhone) {
  const doStep = allPhone
    ? ["p", alt, altWhy]
    : ["l", "Do the lesson’s hands-on steps in Ubuntu (WSL): " + topic + ".", "Why: Git and Sphinx run in your Ubuntu terminal, so the commands wait for the laptop.", alt, altWhy];
  return { k: "doc", name: "Document", time: "14:30", len: "30 min", sub: "Git and Sphinx · " + topic, link: LINKS.daily,
    steps: [["p", "Open today’s Document lesson in your Daily Lessons doc and read it through once.", READ_WHY], doStep],
    q: q, a: a };
}
function fix(day, partA, partB, q, a, outline) {
  return { k: "fix", name: "FixFirst", time: "10:15", len: outline ? "about 2 hours (outline)" : "about 2 hours",
    sub: outline ? "Full lesson is written that morning" : "Part A · service, 75 min · Part B · app, 45 min",
    link: LINKS.course + (outline ? "#week-3" : "#d-" + day),
    parts: [["Part A · Service", partA], ["Part B · App", partB]], q: q, a: a };
}
function buffer(name, k, time) {
  return { k: k, name: name, time: time, len: "30 min", sub: "Buffer day", link: LINKS.daily,
    steps: [["p", "Catch up on any " + name + " lesson you skipped. If none, rest or reread one earlier lesson.", "Why: buffer days absorb missed days, so one bad day doesn’t push the whole plan back."]] };
}
function sunday(title, extra) {
  return { title: title, sunday: true, tracks: [
    { k: "rev", name: "Weekly review", time: "09:30", len: "15 min", sub: "In your Daily Lessons doc", link: LINKS.daily,
      steps: [
        ["p", "Open this week’s review in the Daily Lessons doc and count what you finished: guides written, emails sent, replies.", "Why: counting what you did shows progress before money does, and tells you what to change."],
        ["p", "Answer the review’s three self-check questions from memory, then check them.", "Why: pulling an answer from memory makes it stick better than rereading."],
        ["p", "Reply in a Claude chat with what you finished or skipped.", "Why: skipped lessons then move into buffer days instead of piling up."]
      ].concat(extra || []) },
    { k: "qual", name: "Quality", time: "after review", len: "weekly", sub: "8D, then ISO 9001:2026", link: LINKS.daily,
      steps: [["p", "Do this week’s Quality lesson (it has its own schedule in the Daily Lessons doc).", "Why: it’s reading and short answers, so it works fully on the phone."]] }
  ] };
}

const PLAN = {
"2026-12-14": { title: "The business on one page", tracks: [
  build("Outreach Log sheet and a copy of your workflow",
    "Make the Outreach Log sheet now in the Google Sheets app, with the columns the lesson lists. Copying the workflow waits for the laptop.",
    "Why: the sheet is half the lesson and needs no laptop, so the laptop part shrinks to one step.",
    "Why copy the workflow instead of editing the original?",
    "So the working version stays safe. If the copy breaks, you still have one that works."),
  fix("2026-12-14", [
    ["p", "Open Competitors, Snags and Plan and read “The new plan” and “The three snags”. Write each snag as one line in your notebook.", "Why: the snags (protected order data, EU return rights, battery safety) decide what the app may and may not do."],
    ["p", "Write the value formula: returns per month × share with no fault found × cost per return = money lost each month. Fill it in with 200 returns, 60% and $25.", "Why: 200 × 0.6 × $25 = $3,000 a month. A store owner decides with a number like this. These are sample numbers, not real data."],
    ["p", "Write three “no fault found” returns you remember from LITEON, one sentence each: what the customer said, and what was actually wrong.", "Why: these are your proof that you know the problem from the inside. They go in your emails as real stories."],
    ["p", "Write a three-sentence description of FixFirst in your own words: who it’s for, the problem, what they get.", "Why: your own sentence is what you’ll say on a call or type in an email, so it has to sound like you."]
  ], [
    ["p", "On paper, draw four boxes: Store admin, Storefront, Your app, Theme app extension. Draw arrows: admin ↔ your app, extension → storefront.", "Why: every Shopify app is these four pieces. FixFirst v1 lives mostly in the extension box, which is why it never needs to read orders."],
    ["p", "Go to shopify.dev in your phone browser, choose Log in and create a free developer account.", "Why: it’s free and lets you make test stores and apps without paying for a Shopify plan."],
    ["p", "In the Dev Dashboard, create a dev store named fixfirst-test, with generated test data if it offers it. If the page is cramped on the phone, leave this one for the laptop.", "Why: a dev store is a sandbox with fake products and no real customers, so nothing you break matters."]
  ], "In the value formula, what does “share with no fault found” mean?",
     "The share of returned products that actually work fine. Those returns are usually setup or how-to problems, which is what a guide can prevent."),
  doc("git config, the public repo fixfirst-guides, clone, first README",
    "Write the README text in your Notes app: one line on what the site is, one on who it’s for, and the three FixFirst safety rules.",
    "Why: at the laptop you then only paste it in, and the hard part (deciding what to say) is done.",
    "Why does the README come first?",
    "It’s the first thing anyone sees in the repo, and writing it makes you say what the project is before you build it.")
]},
"2026-12-15": { title: "Anatomy of a fix guide", tracks: [
  build("the Gmail Trigger",
    "Send yourself two test emails from your phone: one that reads like a store reply, one that doesn’t.",
    "Why: the trigger needs real emails to catch, so your test data is ready when you sit down.",
    "What does a trigger node do?",
    "It starts the workflow when something happens (here, a new email), so it runs without you clicking Execute."),
  fix("2026-12-15", [
    ["p", "Open the Reliefband guide and the CHARGit guide. For each, label the parts in your notebook: title, symptom sections, numbered steps, the check after each fix, the safety stop, the return link.", "Why: you’re taking apart a working example to see its structure, the way you’d tear down a returned unit."],
    ["p", "Write your own template: the headings only, in order, on one page.", "Why: a template makes every guide faster and the same shape, which is what makes it a product you can sell in packs."],
    ["p", "Copy the three safety rules to the top of your template, word for word: 1. Never tell a customer to open the device. 2. Heat, swelling, smoke or a burning smell: stop using it and start a return. 3. Every guide ends with “Still not working? Start a return” and the store’s return link.", "Why: rules 1 and 2 keep people safe with batteries. Rule 3 matters because EU buyers can return within 14 days for any reason."]
  ], [
    ["l", "In Ubuntu, install nvm, then Node LTS (check with node -v), then Shopify CLI (check with shopify version). The exact commands are in the course.", "Why: Shopify’s tools run on Node.js, and the commands run in your laptop’s terminal.",
     "Write one line each on what nvm, Node.js and Shopify CLI are for. Check against the course’s Part B “Why” lines.", "Why: knowing what each tool does makes the install messages make sense instead of looking like noise."]
  ], "Why must every guide end with the return link?",
     "A guide must help, never block a return. EU buyers can return within 14 days for any reason."),
  doc("commit and push, a .gitignore",
    "On paper, write the loop: edit → git add → git commit → git push, with one line on what each does.",
    "Why: this loop is most of daily Git. Knowing it by heart makes the terminal steps quick.",
    "Why must API keys never be committed?",
    "Git keeps every past version, so a key stays in the history even after you delete the file. On a public repo anyone can copy it.")
]},
"2026-12-16": { title: "Find the real problems", tracks: [
  build("classify replies",
    "On paper, write the reply categories the lesson uses, with one sample reply sentence for each.",
    "Why: examples show the AI where the lines between categories are, so sorting is more consistent.",
    "Why give the classifier a sample for each category?",
    "Samples show where one category ends and the next starts, so borderline replies get sorted the same way each time."),
  fix("2026-12-16", [
    ["p", "Open the Prospects sheet. Pick one High-fit store whose complaints are about setup or use, not breakage, and choose one of its products (not Reliefband or CHARGit).", "Why: this will be the first guide fully written by you, so it should be a fresh product."],
    ["p", "Read 15 to 20 of that product’s 1 and 2 star reviews. Tag each: setup, how-to, defect or shipping.", "Why: only setup and how-to problems can be fixed by a guide. Tagging shows what share FixFirst could prevent."],
    ["p", "Find the official manual (usually a PDF on the brand’s support page) and save it to the Files app.", "Why: the guide must agree with the manual. If they disagree, the brand is right about its own device."],
    ["p", "List the top five how-to problems, titled in the customers’ own words (“Won’t connect to my phone”).", "Why: shoppers search with their words, not the manual’s."]
  ], [
    ["l", "In Ubuntu: shopify app init (React Router app, named fixfirst-app), then shopify app dev, install it on fixfirst-test, click Generate a product, press q to stop.", "Why: this proves the full loop works: your code, Shopify’s API, your store.",
     "Open your dev store admin in the phone browser and look around Products and Settings → Apps.", "Why: when the app opens inside the admin tomorrow, the screens will already be familiar."]
  ], "Why does a guide only help with setup and how-to problems?",
     "Those are problems the customer can fix by doing something differently. Defects and shipping damage need a repair or replacement."),
  doc("a branch and a pull request (with a template)",
    "On github.com in your phone browser, open any open-source repo’s Pull requests tab and read one PR description.",
    "Why: seeing how others describe a change shows you what a good PR looks like before you write one.",
    "Why work on a branch instead of main?",
    "main stays working while you try changes. The pull request lets you review the change before it joins main.")
]},
"2026-12-17": { title: "Write your first guide", tracks: [
  build("update the log",
    "In the Outreach Log sheet, add one made-up row by hand, exactly as the workflow should write it.",
    "Why: a target row shows you what “done” looks like, so you can tell right away if the workflow wrote it wrong.",
    "Why update a store’s existing row instead of always adding a new one?",
    "One row per store keeps the log countable. Duplicate rows would inflate your reply counts for Dec 26 and Jan 9."),
  fix("2026-12-17", [
    ["p", "Using your template, write a guide for the top three problems (Notes or Google Docs on the phone). One instruction per step, starting with a verb.", "Why: one action per step is the core of Simplified Technical English. A stressed customer can follow it without rereading."],
    ["p", "After each fix, add a check line: what the customer should see if it worked (“The light turns solid blue.”).", "Why: without a check, people don’t know whether to move on or start a return."],
    ["p", "Add the three safety rules where they apply, and the return link at the end.", "Why: these are fixed parts of every guide, so stores can trust any guide you send."],
    ["p", "At the top, write “Written by Brian” and the date.", "Why: it keeps your work separate from Claude’s. This is your first portfolio piece that’s fully yours."]
  ], [
    ["l", "In ~/projects/fixfirst-app, run ls and find app, extensions, prisma and shopify.app.toml. Then run grep scopes shopify.app.toml.", "Why: knowing where things live means you can read an error and know which part broke.",
     "From memory, write what each of the four items is for, then check with the course: app (admin pages and server code), extensions (your guide block), prisma (login sessions), shopify.app.toml (settings).", "Why: recalling it first, then checking, is what makes it stick."]
  ], "Why must FixFirst v1 never ask for order scopes?",
     "Shopify treats order data as protected and requires a review first. V1 doesn’t need orders, so leaving them out keeps it simple and quick to approve."),
  doc("Sphinx setup",
    "Learn two reStructuredText basics now: a heading is a line of text with a line of === under it, and a list item starts with “- ”.",
    "Why: these two cover most of a guide page, so tomorrow’s page goes fast.",
    "What does Sphinx do?",
    "It turns plain-text .rst files into a finished website. You write the content and it handles the layout and menus.")
]},
"2026-12-18": { title: "Test the guide like a customer", tracks: [
  build("the daily follow-up list",
    "Look at your Prospects sheet and write which stores would be on tomorrow’s follow-up list, and why.",
    "Why: you’ll know the right answer before the workflow gives you one, so you can check it.",
    "Why does the workflow send the list to you instead of emailing stores?",
    "You stay the one who writes and sends. Nothing goes out in your name without you."),
  fix("2026-12-18", [
    ["p", "Read your guide as if you’d never seen the product. For each step: is there one action, and can I see the result? Circle what fails.", "Why: you know the product now, so you skip gaps without noticing. Reading as a stranger finds them."],
    ["p", "Check every step against the manual. Note the page number next to each step.", "Why: page numbers let you or the store verify any step in seconds."],
    ["p", "In the Claude app, paste your guide and the manual pages, and ask only for errors and unclear steps, not rewrites. Decide each change yourself.", "Why: Claude as reviewer, you as author. The guide stays yours."]
  ], [
    ["l", "Run shopify app generate extension, choose Theme app extension, name it fix-guide. Then ls extensions/fix-guide/blocks and find {% schema %} in the .liquid file.", "Why: a theme app extension lets a store owner add your block without touching theme code.",
     "Learn Liquid’s two marks: {{ }} prints a value, {% %} runs logic. Write one example of each in your notebook.", "Why: with these two, the sample block file reads like sentences instead of symbols."]
  ], "What does the {% schema %} part of a block do?",
     "It tells the theme editor what settings the block has, such as a heading box or a link box."),
  doc("your guide #1 page",
    "Turn guide #1 into reStructuredText in Notes: headings, numbered steps (#.), and the safety rules in a “.. warning::” block.",
    "Why: the writing is done on the phone, so at the laptop you only save and build.",
    "Why put the safety rules in a warning box?",
    "It shows as a colored box readers can’t miss, and it looks the same on every guide.")
]},
"2026-12-19": { title: "Send your first three emails", tracks: [
  build("error handling",
    "List three ways the workflow could fail (Gmail sign-in expires, the sheet is renamed, the AI call fails) and what you’d want to happen for each.",
    "Why: deciding the response first makes the error branch quick to build.",
    "What is an error workflow for?",
    "It runs when another workflow fails and tells you, so a silent failure doesn’t quietly lose replies."),
  fix("2026-12-19", [
    ["p", "Open Outreach emails. Pick three High-fit stores, including the one whose product you wrote about.", "Why: the store you wrote for gets a finished guide as a gift, your strongest opening."],
    ["p", "Rewrite each first email in your own words, under 120 words: your LITEON returns experience, one specific complaint from their reviews, and a question, not a pitch.", "Why: a question invites a reply; a pitch invites a delete."],
    ["p", "Send them yourself from your own email. In the Prospects sheet, set Status to Sent with today’s date.", "Why: sending is the real test. The date tells you when to follow up (Dec 25)."]
  ], [
    ["p", "In the Shopify admin (phone browser), go to Settings → Metafields and metaobjects → Products. Add demo.avg_rating, type Integer, and set it to 4 on one product.", "Why: the sample block reads this field, and your guides will be stored the same way."],
    ["l", "Run shopify app dev. In Online Store → Themes → Customize, add the star-rating app block to the product template and view the product.", "Why: the block is served by the app running on your laptop.",
     "In the admin on your phone, find Online Store → Themes → Customize, so the path is familiar.", "Why: the laptop step is then one quick run instead of hunting through menus."]
  ], "Why ask a question in the email instead of pitching?",
     "A question invites a reply. A pitch asks for a decision the store isn’t ready to make, so it gets deleted."),
  doc("the toctree (the site’s menu)",
    "Sketch the site’s menu on paper: Home, Guides (each guide under it), How FixFirst works.",
    "Why: the toctree is that sketch written as a list, so you’re just copying it in.",
    "What is a toctree?",
    "The list in index.rst that tells Sphinx which pages exist and in what order. It builds the menu.")
]},
"2026-12-20": sunday("Sunday · Week 1 review"),
"2026-12-21": { title: "Your own guide block", tracks: [
  build("AI draft answers (drafts only)",
    "Write two short answers to common store questions yourself, in Notes.",
    "Why: these become the examples the AI drafts follow, so the drafts sound like you.",
    "Why does the AI only make drafts?",
    "You read every message before it goes out, so the AI can’t send something wrong in your name."),
  fix("2026-12-21", [
    ["p", "Check for replies. Answer each one yourself. If you can’t answer a question, say you’ll find out by tomorrow.", "Why: a fast, honest answer builds more trust than a perfect late one."],
    ["p", "Write any objection word for word (“We already have a returns app”), with a one-sentence answer.", "Why: objections repeat, so an answer written once gets better each time. (FixFirst comes before a returns app, not instead of it.)"],
    ["p", "Pick the product for guide #2 and tag its reviews, as on Dec 16.", "Why: doing the research today means tomorrow is only writing."]
  ], [
    ["l", "Create extensions/fix-guide/blocks/fix_guide.liquid with the code in the course. Run shopify app dev, add the Fix guide block, paste problem 1. Open a second product.", "Why: you’re testing your own code where a store owner will use it.",
     "Read the block code in the course and point to the three settings in its schema: heading, guide, return_url.", "Why: once you know what each setting does, any typo at the laptop is easy to spot."]
  ], "Why does the second product show the same guide?",
     "Block settings belong to the template, so every product using that template shares them. Tomorrow’s metafield fixes it."),
  doc("images",
    "Take the photos one guide would need (a button, a light, a port) with your iPhone, on a plain background.",
    "Why: the camera is on your phone anyway, so the laptop part is only adding files.",
    "Why add alt text to every image?",
    "Screen readers read it aloud, and it shows if the image fails to load.")
]},
"2026-12-22": { title: "A different guide for each product", tracks: [
  build("a getting-started email demo",
    "Write the getting-started email by hand in Notes: three lines, what the store gets and the first step.",
    "Why: the workflow only sends it; the words have to be yours.",
    "Why send a getting-started email?",
    "A new client knows what happens next without a call, which makes delivery feel professional."),
  fix("2026-12-22", [
    ["p", "Set a timer and write guide #2 with your template. Write the time it took on the guide.", "Why: time per guide sets your price. At 2 hours, a 5-guide pack for $300 is about $30 an hour."],
    ["p", "Test it as a stranger and check it against the manual, as on Dec 18.", "Why: the testing habit is what makes your guides worth paying for."]
  ], [
    ["p", "In the admin, add a product metafield definition: name Fix guide, custom.fix_guide, type Rich text.", "Why: a metafield is stored on each product, so each product can carry its own guide."],
    ["l", "In fix_guide.liquid, replace {{ block.settings.guide }} with the if/else from the course.", "Why: the code file lives on your laptop.",
     "Read the if/else in the course and write one sentence: what shows when a product has no guide?", "Why: knowing the fallback means you can test both cases on purpose."],
    ["p", "Fill in the Fix guide field on two products with different text (phone OK). View both later at the laptop with shopify app dev running.", "Why: two products, two guides proves the per-product design works."]
  ], "What does metafield_tag do?",
     "It turns the rich text in the metafield into proper headings and lists on the page."),
  doc("publish to GitHub Pages",
    "On github.com, open your fixfirst-guides repo’s Settings → Pages so you know where the setting is.",
    "Why: finding the setting is the slow part; the switch itself takes seconds.",
    "Why GitHub Pages?",
    "It hosts a static site free from your repo, and the site updates each time you push.")
]},
"2026-12-23": { title: "Price it and put a real guide in", tracks: [
  build("export the workflow as JSON",
    "Read the lesson and note which parts of an export could point to your accounts, so you know what to check before sharing.",
    "Why: a shared export is public, so checking it is part of the job.",
    "Why check an exported workflow before sharing it?",
    "Exports can name your credentials and IDs. Checking first keeps your accounts private."),
  fix("2026-12-23", [
    ["p", "For the store you wrote guide #1 for, fill in the value formula with your best estimates. Label them as estimates.", "Why: a number tied to their store convinces more than a general claim, and labeling keeps it honest."],
    ["p", "Write your offer in one paragraph: 5 guides for their top products, delivered in a week, $300 founding price (normally $400), one round of changes.", "Why: a clear offer lets someone say yes without a sales call."]
  ], [
    ["p", "On a test product, paste guide #1 into the Fix guide field, keeping headings and numbered steps.", "Why: real content shows formatting problems that test text hides."],
    ["l", "With shopify app dev running, open the preview on your iPhone and fix anything hard to read.", "Why: the preview only works while the app runs on the laptop.",
     "Read guide #1 on your phone now and mark any step longer than two lines.", "Why: long steps are the most common phone problem, and you can fix the text before the preview."]
  ], "Why label your estimates as estimates?",
     "It keeps the offer honest. A store owner who later finds a made-up number stops trusting the rest."),
  doc("your guide #2 page",
    "Turn guide #2 into reStructuredText in Notes, as you did for guide #1.",
    "Why: the second time is faster, and the laptop part is only saving and building.",
    "Which reStructuredText mark makes a numbered list?",
    "#. at the start of each line. Sphinx numbers them for you.")
]},
"2026-12-24": { title: "A 60-second demo, and your code on GitHub", tracks: [
  build("test 10 replies",
    "Write the 10 test replies in Notes now, all different (interested, a question, not now, unsubscribe, and so on).",
    "Why: at the laptop you just paste them in.",
    "Why test 10 different replies instead of one?",
    "One test proves one case works. Ten varied replies show where the classifier gets confused."),
  fix("2026-12-24", [
    ["p", "Write a three-line script: the problem in the customer’s words, the guide fixing it on the product page, the return link at the bottom.", "Why: problem, fix, proof. Short demos show the buyer’s problem solved, not a tour of features."],
    ["l", "Record the demo at phone width with Snipping Tool’s video option or Xbox Game Bar (Win+Alt+R). Under 60 seconds.", "Why: the product page only runs from your laptop.",
     "Practice reading the script aloud with a timer until it fits in 60 seconds.", "Why: with the timing worked out, recording is one or two takes."]
  ], [
    ["p", "On github.com, create a private repo named fixfirst-app with no README.", "Why: private, because the code will become a product. No README, so the first push doesn’t clash."],
    ["l", "Check that .env is in .gitignore, then git init, add, commit and push (commands in the course).", "Why: the code is on your laptop.",
     "Write in your own words why .env must never be pushed.", "Why: knowing the reason means you’ll stop and check every time, not only when a lesson says so."]
  ], "Why treat a key pushed to a private repo as leaked?",
     "Private repos can be shared, forked or exposed later, and Git history keeps the key even after you delete it."),
  doc("the How FixFirst works page",
    "Write the page text in Notes: who it’s for, the four steps (manual and reviews → guide → product page → fewer returns) and the safety rules.",
    "Why: the writing is the lesson; the laptop part is saving the file.",
    "Why have a How it works page?",
    "Store owners read it before replying. It answers “what do I get” without a call.")
]},
"2026-12-25": { title: "Follow up (short day)", tracks: [
  fix("2026-12-25", [
    ["p", "For each Dec 19 email with no reply, send a two-line follow-up with your demo video link.", "Why: most replies come after a follow-up, and the video gives them something new."],
    ["p", "Update the Prospects sheet.", "Why: the sheet is how you’ll count results on Jan 9."]
  ], [
    ["p", "Reread snag 1 in Competitors, Snags and Plan. Write one line: what v1 does without order data, and what a later version could do with it.", "Why: stores will ask this. Knowing it keeps v1 small and quick to approve."]
  ], null, null),
  doc("an edit pass", "Open your live guide site on your phone and read each page as a shopper. Note anything hard to read on a small screen.",
    "Why: most of your readers will be on phones, so this is the real test.",
    "Why edit on the phone?", "It’s where shoppers will read the guides, so problems show up there first.", true)
]},
"2026-12-26": { title: "Week review and a real name", tracks: [
  { k: "build", name: "Build", time: "09:30", len: "30 min", sub: "n8n · retro", link: LINKS.daily, steps: [
    ["p", "Do the retro on your phone: what worked, what broke, and what you’d change in the Reply Watcher.", "Why: a short written retro turns two weeks of mistakes into rules for next time."]],
    q: "Why write a retro down?", a: "Memory blurs within days. Written notes are what you’ll actually use when you build the next workflow." },
  fix("2026-12-26", [
    ["p", "Count: guides written, emails sent, replies, conversations, any money promised.", "Why: counting activity shows progress before income does, and tells you what to change."],
    ["p", "Pick a final name (“FixFirst” is taken by a Berlin startup). Start from GuideFirst, FixPath and SetupSure, or your own. Search each for existing businesses and a free .com.", "Why: change it now, while only a few stores have heard it."]
  ], [
    ["p", "Write the app’s README.md yourself: what it does, how to run it (shopify app dev), and the three safety rules. On the phone: github.com → fixfirst-app → Add file → Create new file. Run git pull at the laptop afterward.", "Why: it’s your own documentation, so it counts for your portfolio. The pull keeps your laptop copy in step."],
    ["p", "Reply in a Claude chat with your counts and your new name.", "Why: Weeks 3 and 4 are written from these numbers, so they fit what actually happened."]
  ], "Why does the Jan 9 decision use a fixed rule?",
     "So you don’t switch direction on a feeling. The number of paying stores decides."),
  doc("link it everywhere", "Add your guide site link to your email signature, LinkedIn and the Prospects sheet notes.",
    "Why: a live sample linked in every message does the convincing for you.",
    "Why link a live site instead of attaching a file?", "A link is one tap on a phone, always shows the newest version, and proves the guides are real.", true)
]},
"2026-12-27": sunday("Sunday · Week 2 review"),
"2026-12-28": { title: "Outreach batch 2", tracks: [ buffer("Build", "build", "09:30"),
  fix("2026-12-28", [["p", "Outreach batch 2: five more stores. Full steps are in the course that morning.", "Why: replies are a numbers game, so each batch raises your odds before Jan 9."]],
    [["l", "App: an admin page listing products, with or without a guide.", "Why: the code runs on the laptop.", "List on paper which dev store products have a guide and which don’t. That’s what the page will show.", "Why: you’ll know the right output before you write the code."]], null, null, true),
  buffer("Document", "doc", "14:30") ]},
"2026-12-29": { title: "Guide #3", tracks: [ buffer("Build", "build", "09:30"),
  fix("2026-12-29", [["p", "Guide #3, timed. Compare the time with guide #2.", "Why: if you’re getting faster, your hourly rate on a $300 pack is going up."]],
    [["l", "App: edit a product’s guide from your admin page.", "Why: the code runs on the laptop.", "Sketch the edit screen: product name, guide box, Save button.", "Why: a sketch keeps the code small and focused."]], null, null, true),
  buffer("Document", "doc", "14:30") ]},
"2026-12-30": { title: "Follow-ups and replies", tracks: [ buffer("Build", "build", "09:30"),
  fix("2026-12-30", [["p", "Follow-ups and replies.", "Why: most replies come after a follow-up."]],
    [["l", "App: the return link as one app-wide setting.", "Why: the code runs on the laptop.", "Write one sentence on why one setting beats typing the link into every block.", "Why: one change then updates every guide, and no guide can have a wrong link."]], null, null, true),
  buffer("Document", "doc", "14:30") ]},
"2026-12-31": { title: "Short day (album due)", tracks: [ buffer("Build", "build", "09:30"),
  fix("2026-12-31", [["p", "Replies only.", "Why: the album is due, so FixFirst only keeps warm leads warm today."]], [], null, null, true),
  buffer("Document", "doc", "14:30") ]},
"2027-01-01": { title: "Short day", tracks: [
  fix("2027-01-01", [["p", "Write what gave you energy and what drained you over the last three weeks.", "Why: it shows which parts of this work you’d want to keep doing, which matters for the Jan 9 decision."]], [], null, null, true) ]},
"2027-01-02": { title: "Send your offer", tracks: [
  fix("2027-01-02", [["p", "Send your offer paragraph to every warm reply.", "Why: a warm reply is someone who already said yes to talking. The offer gives them something to say yes to."]],
    [["l", "App: test the block on a second free theme.", "Why: the preview runs from the laptop.", "In the admin on your phone, add a second free theme so it’s ready.", "Why: then the laptop step is only testing."]], null, null, true) ]},
"2027-01-03": sunday("Sunday · Week 3 review"),
"2027-01-04": { title: "A delivery checklist", tracks: [
  fix("2027-01-04", [["p", "Write a delivery checklist for a 5-guide pack.", "Why: a checklist lets you deliver the same quality every time, even on a bad day."]],
    [["p", "App: plan the getting-started email with your n8n track.", "Why: planning is writing, so it works on the phone."]], null, null, true) ]},
"2027-01-05": { title: "Outreach batch 3", tracks: [
  fix("2027-01-05", [["p", "Outreach batch 3: five stores.", "Why: a third batch gives your Jan 9 count a fair sample."]],
    [["l", "App: screenshots for a future App Store listing.", "Why: the app runs on the laptop.", "Write the captions for each screenshot.", "Why: captions decide which screens are worth capturing."]], null, null, true) ]},
"2027-01-06": { title: "Hold one conversation", tracks: [
  fix("2027-01-06", [["p", "Hold one conversation with a store owner (real, or practice with someone).", "Why: hearing objections out loud is the fastest way to sharpen the offer."]],
    [["p", "App: list what Shopify asks for before an app is listed (read shopify.dev).", "Why: knowing the requirements early stops you building something Shopify won’t accept."]], null, null, true) ]},
"2027-01-07": { title: "Follow-ups", tracks: [
  fix("2027-01-07", [["p", "Follow-ups.", "Why: most replies come after a follow-up."]],
    [["p", "App: compare hosting options and their monthly cost.", "Why: hosting cost is part of your price, so you need the number before you sell the app."]], null, null, true) ]},
"2027-01-08": { title: "Proof", tracks: [
  fix("2027-01-08", [["p", "Turn your best result into a before-and-after proof.", "Why: one real result convinces more than any claim."]],
    [["p", "App: update the README (github.com on the phone works; run git pull at the laptop after).", "Why: the README should match what the app does now."]], null, null, true) ]},
"2027-01-09": { title: "Decision day", tracks: [
  fix("2027-01-09", [["p", "Count paying stores. 3 or more: build the real app with them. 1 or 2: keep selling the service. None: review the offer and emails with Claude.", "Why: a fixed rule decides, not a feeling."]],
    [["p", "Review the app with the decision above.", "Why: the decision says whether the app is next, or the service."]],
    "What do 1 or 2 paying stores mean?", "Keep selling the service and widen outreach. There’s interest, but not enough yet to build the full app.", true) ]}
};
