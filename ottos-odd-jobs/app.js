import { TRACKS, FIELD } from "./content.js";
import * as G from "./game.js";
import { scene, portrait } from "./scene.js";

const VERSION = "1.0.6";
const KEY = "ooj-save2", OLD_KEY = "ooj-save", $ = id => document.getElementById(id), main = $("main");
const raw = x => String(x).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* Lessons call him Otto; show the name the player chose. Never used on the player’s own text. */
const esc = x => raw(S && !S.name.includes("Otto") ? String(x).replace(/Otto/g, S.name) : x);
const who = l => esc(l.client.split(",")[0].replace(/ himself$/, ""));
const usd = n => (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-US");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const niceDay = k => { const n = G.daysBetween(today(), k); return n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`; };
const dateText = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
const today = () => G.dayKey();
const say = t => { $("live").textContent = ""; setTimeout(() => { $("live").textContent = t; }, 50); };

let S = null, saveOk = true, income = 0, job = null;
try {
  const now = localStorage.getItem(KEY);
  /* Games saved before seals existed are carried over once. A save that fails the seal is set aside, not lost. */
  if (now === null) S = G.clean(JSON.parse(localStorage.getItem(OLD_KEY)), today());
  else { try { S = G.unpack(JSON.parse(now), today()); } catch (_) {} if (!S) localStorage.setItem(KEY + "-refused", now); }
} catch (_) {}
if (!S) S = G.fresh(today());
function save() { try { localStorage.setItem(KEY, JSON.stringify(G.pack(S))); localStorage.removeItem(OLD_KEY); saveOk = true; } catch (_) { saveOk = false; } }
function newDay() { const n = G.collect(S, today()); if (n) income = n; save(); }

/* ---------- shared pieces ---------- */
const stars = (n, label = true) => `<span class="stars" ${label ? `role="img" aria-label="Mastery ${n} of 4"` : 'aria-hidden="true"'}>${[1, 2, 3, 4].map(i => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>`;
const bar = (x, label) => `<progress max="100" value="${Math.round(x * 100)}" aria-label="${esc(label)}">${Math.round(x * 100)}%</progress>`;
const street = mood => `<section class="street">${scene(S, mood)}<div class="till"><span class="cash">${usd(S.cash)}</span><span>${G.dailyIncome(S) ? `Skills earn ${usd(G.dailyIncome(S))} a day` : "In the cash box"}</span></div></section>`;

/* ---------- shop ---------- */
function shop() {
  if (!S.met) return welcome();
  const due = G.dueLessons(S, today()), next = G.nextLesson(S);
  const first = due[0] || (next && G.isOpen(S, next) ? next : null), lead = first && G.lessonFor(S, first.id);
  const inc = income; income = 0;
  main.innerHTML = street("ok") + `<div class="page">
  ${saveOk ? "" : `<p class="note warn">This browser is not saving your game. Private browsing often causes this. Use Settings to download a backup.</p>`}
  ${inc ? `<p class="note">While you were away, the skills ${esc(S.name)} already has earned ${usd(inc)}.</p>` : ""}
  ${lead ? `<section class="lead"><h1>${due.length ? `${who(lead)} is back` : `${who(lead)} has a job`}</h1>
    <blockquote>${due.length ? `One more time, please. I want to see that you still know “${esc(lead.title)}.”` : esc(lead.ask)}</blockquote>
    <a class="btn" href="#job/${lead.id}">Take the job</a>
    <p class="mute">${due.length ? `A repeat visit raises mastery. ${plural(due.length, "client")} waiting today.` : `Pays up to ${usd(maxPay(lead, "new"))}. About 5 minutes.`}</p></section>`
    : `<section class="lead"><h1>All caught up</h1><p>Every skill is learned and nobody is due back today. ${nextDue()}</p></section>`}
  <h2>Job board</h2>
  ${TRACKS.map(t => trackCard(t, lead && lead.track === t.id)).join("")}</div>`;
}
const maxPay = (l, kind) => { const b = l.pay * G.PAY_SHARE[kind], w = Math.round(b) + Math.round(b * 0.25); return w + Math.round(w * S.premises * 0.1); };
function nextDue() { const d = Object.values(S.lessons).filter(l => l.level).map(l => l.due).sort()[0]; return d ? `The next repeat visit is ${niceDay(d)}.` : ""; }
function trackCard(t, open) {
  const xs = G.LESSONS.filter(l => l.track === t.id).map(l => G.lessonFor(S, l.id)), f = S.field[t.id], fo = G.fieldOpen(S, t.id), done = xs.filter(l => G.level(S, l.id)).length;
  return `<details class="track t-${t.id}"${open ? " open" : ""}><summary><span><b>${esc(t.name)}</b><span class="mute">${esc(t.goal)}</span></span><span class="count">${done} of 4</span></summary><ul>
  ${xs.map(l => { const lv = G.level(S, l.id), ok = G.isOpen(S, l), due = G.isDue(S, l.id, today());
    const inner = `<span><b>${esc(l.title)}</b><span class="mute">${!ok ? "Finish the job above first" : due ? "Client is back today" : lv ? `Next visit ${niceDay(S.lessons[l.id].due)}` : `${esc(l.client)}, up to ${usd(maxPay(l, "new"))}`}</span></span>${lv ? stars(lv) : ""}`;
    return `<li>${ok ? `<a class="${due ? "due" : ""}" href="#job/${l.id}">${inner}</a>` : `<div class="locked">${inner}</div>`}</li>`; }).join("")}
  <li>${fo ? `<a href="#field/${t.id}"><span><b>Real job: ${esc(FIELD[t.id].title)}</b><span class="mute">${f && f.paid ? `Paid ${usd(f.paid)}. Open to improve it` : `Done in your own AI tool, up to ${usd(Math.round(G.FIELD_PAY * (1 + S.premises * 0.1)))}`}</span></span></a>` : `<div class="locked"><span><b>Real job: ${esc(FIELD[t.id].title)}</b><span class="mute">Opens when all four skills are learned</span></span></div>`}</li></ul></details>`;
}
function welcome() {
  main.innerHTML = street("ok") + `<div class="page"><section class="lead"><h1>Otto has a folding table and a plan</h1>
  <p>People bring him odd jobs. Each one takes an AI skill he doesn’t have yet, so you learn it together, then do the work.</p>
  <p>He gets paid for what you master. Clients come back after a day, then three, then a week, because recalling something after a gap is what makes it stick.</p>
  <form id="hello"><label for="nm">Name on the sign</label><div class="row"><input id="nm" maxlength="12" value="${raw(S.name)}" autocomplete="off"><button class="btn">Open for business</button></div></form></section></div>`;
  $("hello").onsubmit = e => { e.preventDefault(); S.name = G.cleanName($("nm").value); S.met = true; save(); location.hash = "#job/" + G.LESSONS[0].id; };
}

/* ---------- a job: read, tasks, invoice ---------- */
const shuffle = n => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function startJob(id) {
  const lesson = G.lessonFor(S, id);
  if (!lesson || !G.isOpen(S, lesson)) { location.hash = "#shop"; return; }
  if (!job || job.id !== id || job.stage === "done") {
    const kind = G.visitKind(S, id, today());
    job = { id, lesson, kind, tasks: G.pickTasks(lesson, kind), stage: kind === "new" ? "read" : "task", i: 0, scores: [] };
    if (job.stage === "task") setTask();
  }
  drawJob();
}
function setTask() { const k = job.tasks[job.i], n = (k.o || k.s || k.i).length; let ord = k.t === "spot" ? [...Array(n).keys()] : shuffle(n); if (k.t === "order" && ord.every((x, i) => x === i)) ord.reverse(); job.ord = ord; job.a = k.t === "pick" ? null : []; job.tries = 0; job.fb = null; job.out = new Set();
  /* An ordering task is taught first on a new job. Repeat visits start with the question, because recalling is the point; the page stays one tap away. */
  job.teach = !!k.learn && job.kind === "new"; job.peek = false; }
function drawJob(focus = true) {
  const l = job.lesson, steps = job.tasks.length, at = job.stage === "read" ? 0 : job.stage === "done" ? steps : job.i;
  if (job.stage === "done") return invoice();
  main.innerHTML = `<div class="page work t-${l.track}"><div class="jobtop"><a href="#shop">Leave the job</a>${bar((at + (job.fb && job.fb.end ? 1 : 0)) / steps, "Job progress")}</div>${job.stage === "read" ? readView(l) : taskView()}</div>`;
  if (focus) top();
}
const top = () => { scrollTo(0, 0); const h = main.querySelector("h1"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
const readView = l => `<h1>${esc(l.title)}</h1><div class="client"><blockquote>${esc(l.ask)}<cite>${esc(l.client)}</cite></blockquote></div>
  ${l.read.map(([h, p, ex]) => `<section class="card"><h2>${esc(h)}</h2><p>${esc(p)}</p>${ex ? `<p class="eg">${esc(ex)}</p>` : ""}</section>`).join("")}
  <button class="btn" data-act="begin">${G.level(S, l.id) ? "Back to the work" : "Start the work"}</button>`;

const whyList = xs => xs.map(([a, b]) => `<li><b>${esc(a)}</b><p class="why">${esc(b)}</p></li>`).join("");
const learnBody = n => `${n.idea.map(p => `<p>${esc(p)}</p>`).join("")}
  <h2>What each part does</h2><p class="mute">These are mixed up on purpose. Notice what each one needs before it can happen.</p>
  <ul class="parts">${n.parts.map(([a, b]) => `<li><b>${esc(a)}</b><p>${esc(b)}</p></li>`).join("")}</ul>
  <h2>The same idea in everyday life</h2><p>${esc(n.eg[0])}, in the right order:</p>
  <ol class="orderlist">${whyList(n.eg.slice(1))}</ol>
  <h2>How to work out the order</h2><p>For each step, ask yourself:</p><p class="eg">${esc(n.ask)}</p>`;
const learnView = k => `<p class="mute">Before task ${job.i + 1} of ${job.tasks.length}</p><h1>${esc(k.learn.title)}</h1>${learnBody(k.learn)}
  <button class="btn" data-act="ready">Try it yourself</button>`;
function taskView() {
  const k = job.tasks[job.i], end = job.fb && job.fb.end;
  if (job.teach) return learnView(k);
  return `<p class="mute">Task ${job.i + 1} of ${job.tasks.length}${job.kind === "practice" ? ". Practice, unpaid" : ""}</p>${job.i === 0 && job.kind !== "practice" ? `<p class="note">To get paid, solve every task within two tries, or score 60%. A second-try answer counts half.</p>` : ""}<h1>${esc(k.q)}</h1>${k.ctx ? `<p class="eg">${esc(k.ctx)}</p>` : ""}
  ${k.learn ? `<details class="fold" id="peek"${job.peek ? " open" : ""}><summary>${job.kind === "new" ? "Read the explanation again" : "Need a reminder? Read the explanation"}</summary>${learnBody(k.learn)}</details>` : ""}
  ${{ pick: pickView, multi: multiView, build: multiView, spot: multiView, order: orderView, sort: sortView }[k.t](k, end)}
  <div id="fb">${feedback(k)}</div>
  ${end ? `<button class="btn" data-act="next">${job.i + 1 < job.tasks.length ? "Next task" : "Hand it over"}</button>` : `<button class="btn" data-act="check"${ready(k) ? "" : " disabled"}>Check my work</button>`}`;
}
function feedback(k) {
  const f = job.fb; if (!f) return "";
  if (!f.end) return `<div class="fb oops"><b>Not yet. One more try.</b><p>${job.kind === "practice" ? "" : "A second-try answer earns half. "}${k.t === "pick" ? "" : `${f.off} ${f.off === 1 ? "is" : "are"} off. `}${esc(k.h)}</p></div>`;
  return `<div class="fb ${f.ok ? "good" : "oops"}"><b>${f.ok ? (job.tries === 1 ? "Right first time." : "Got it on the second try.") : "Here is the right answer."}</b><p>${esc(k.w)}</p></div>`;
}
const ready = k => (k.t === "pick" ? job.a !== null : k.t === "order" ? job.a.length === k.s.length : k.t === "sort" ? k.i.every((_, i) => job.a[i] !== undefined) : job.a.some(Boolean));
const state = (on, right, end) => (end ? (right ? "right" : on ? "wrong" : "") : on ? "on" : "");
const tag = (on, right, end) => (!end ? "" : right ? `<em>${on ? "Correct" : "Belongs here"}</em>` : on ? "<em>Doesn’t belong</em>" : "");
const pickView = (k, end) => `<div class="opts" role="group" aria-label="Answers">${job.ord.map(i => `<button class="opt ${state(job.a === i, i === 0, end)}" data-pick="${i}" aria-pressed="${job.a === i}"${end || job.out.has(i) ? " disabled" : ""}>${esc(k.o[i])}${!end ? "" : i === 0 ? "<em>Correct</em>" : job.a === i ? "<em>Your answer. Not right</em>" : ""}</button>`).join("")}</div>`;
function multiView(k, end) {
  const chosen = job.ord.filter(i => job.a[i]).sort((x, y) => x - y);
  const label = k.t === "spot" ? ["Correct", "This one is a problem", "This line is fine"] : null;
  return `<div class="opts ${k.t === "spot" ? "paper" : ""}" role="group" aria-label="Choices">${job.ord.map(i => { const on = !!job.a[i], r = k.o[i][1];
    return `<button class="opt check ${state(on, r, end)}" data-multi="${i}" aria-pressed="${on}"${end ? " disabled" : ""}>${esc(k.o[i][0])}${!end ? "" : label ? (r ? `<em>${on ? label[0] : label[1]}</em>` : on ? `<em>${label[2]}</em>` : "") : tag(on, r, end)}</button>`; }).join("")}</div>
  ${k.t === "build" ? `<div class="prompt"><b>Your prompt</b><p>${chosen.length ? chosen.map(i => esc(k.o[i][0])).join("<br>") : "Choose lines to build it."}</p></div>` : ""}`;
}
const orderView = (k, end) => (end ? `<ol class="orderlist answer">${whyList(k.s.map((x, i) => [x, k.learn.why[i]]))}</ol>` : `
  <p class="mute">Tap the steps in order. Tap a placed step to take it back.</p>
  <ol class="orderlist">${k.s.map((_, n) => { const i = job.a[n]; return i === undefined ? `<li class="empty">${n === job.a.length ? "Next step goes here" : ""}</li>` : `<li><button class="opt on" data-unorder="${n}">${esc(k.s[i])}</button></li>`; }).join("")}</ol>
  <div class="opts">${job.ord.filter(i => !job.a.includes(i)).map(i => `<button class="opt" data-order="${i}">${esc(k.s[i])}</button>`).join("")}</div>`);
const sortView = (k, end) => `<div class="sorts">${job.ord.map(i => { const [x, r] = k.i[i]; return `<div class="sort" role="group" aria-label="${esc(x)}"><p>${esc(x)}</p><div class="bins">${k.b.map((b, n) => `<button class="bin ${state(job.a[i] === n, r === n, end)}" data-sort="${i}:${n}" aria-pressed="${job.a[i] === n}"${end ? " disabled" : ""}>${esc(b)}</button>`).join("")}</div>${end ? `<p class="res ${job.a[i] === r ? "good" : "oops"}">${job.a[i] === r ? "Correct" : `Wrong. It belongs in “${esc(k.b[r])}”`}</p>` : ""}</div>`; }).join("")}</div>`;

/* Redraws in place and puts the keyboard focus back on the same control. */
function redraw(sel) { const y = scrollY; drawJob(false); scrollTo(0, y); const el = sel && main.querySelector(sel); if (el && !el.disabled) el.focus({ preventScroll: true }); }
function touch() { if (job.fb && !job.fb.end) job.fb = null; }
function check() {
  const k = job.tasks[job.i], r = G.mark(k, job.a); job.tries++;
  if (r.ok || job.tries === 2) { job.fb = { end: true, ok: r.ok }; job.scores.push(r.ok ? (job.tries === 1 ? 1 : 0.5) : 0); }
  else { job.fb = { off: r.off }; if (k.t === "pick") { job.out.add(job.a); job.a = null; } if (k.t === "order") { let n = 0; while (job.a[n] === n) n++; job.a = job.a.slice(0, n); } }
  redraw(job.fb.end ? '[data-act="next"]' : ".opt:not(:disabled),.bin"); $("fb").scrollIntoView({ block: "nearest" });
  say($("fb").textContent);
}
main.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.buy) { if (G.buy(S, d.buy, today())) { save(); upgrades(); scrollTo(0, 0); say("Bought."); } return; }
  if (!job) return;
  if (d.act === "begin") { job.stage = "task"; if (!job.ord) setTask(); drawJob(); }
  else if (d.act === "ready") { job.teach = false; drawJob(); }
  else if (d.act === "check") check();
  else if (d.act === "next") { if (++job.i < job.tasks.length) { setTask(); drawJob(); } else { job.res = G.finishJob(S, job.id, job.kind, job.scores, today()); job.stage = "done"; save(); invoice(); } }
  else if (d.pick) { touch(); job.a = +d.pick; redraw(`[data-pick="${d.pick}"]`); }
  else if (d.multi) { touch(); job.a[+d.multi] = !job.a[+d.multi]; redraw(`[data-multi="${d.multi}"]`); const k = job.tasks[job.i]; if (k.t === "build") say(`${job.a[+d.multi] ? "Added to" : "Removed from"} your prompt: ${b.textContent}`); }
  else if (d.sort) { touch(); const [i, n] = d.sort.split(":"); job.a[+i] = +n; redraw(`[data-sort="${d.sort}"]`); }
  else if (d.order) { touch(); job.a.push(+d.order); redraw('[data-order],[data-act="check"]'); say(`Step ${job.a.length} placed: ${b.textContent}`); }
  else if (d.unorder) { touch(); job.a.splice(+d.unorder, 1); redraw("[data-order]"); say(`Removed: ${b.textContent}`); }
});

main.addEventListener("toggle", e => { if (job && e.target.id === "peek") job.peek = e.target.open; }, true);

function invoice() {
  const r = job.res, l = job.lesson, up = r.after > r.before, down = r.after < r.before;
  const next = G.dueLessons(S, today())[0] || G.LESSONS.find(x => x.track === l.track && !G.level(S, x.id) && G.isOpen(S, x)) || G.nextLesson(S);
  const line = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
  main.innerHTML = `<div class="page work"><div class="paid">${portrait(r.passed ? "happy" : "oops")}<h1>${!r.passed ? ({ new: "The client wants it redone", repeat: "No pay this visit", practice: "Worth another look" }[job.kind]) : r.total ? `${usd(r.total)} in the cash box` : "Good practice"}</h1></div>
  <section class="invoice"><h2>${esc(l.title)}</h2><p class="mute">For ${esc(l.client)}</p><dl>
  ${job.scores.map((x, i) => line(`Task ${i + 1}`, x === 1 ? "Right first time" : x ? "Second try" : "Answer shown")).join("")}
  ${r.total ? line("The work", usd(r.work)) + (r.perfect ? line("No mistakes bonus", usd(r.perfect)) : "") + (r.place ? line(`${G.PREMISES[S.premises].name} bonus`, usd(r.place)) : "") + `<div class="total"><dt>Total</dt><dd>${usd(r.total)}</dd></div>` : ""}</dl></section>
  <p>${up ? `Mastery is now ${r.after} of 4, so this skill earns ${usd(r.after * G.RATE)} a day.` : down ? `Mastery slipped to ${r.after} of 4. That happens after a gap, and tomorrow’s visit will help.` : !r.passed && job.kind === "new" ? "To get paid, solve every task, or score 60%. Read it again and redo the job for full pay." : !r.passed && job.kind === "repeat" ? "You can practice now, but practice is unpaid." : ""} ${r.after ? `${who(l)} will be back ${niceDay(r.due)}.` : ""}</p>${r.after ? stars(r.after) : ""}
  <div class="row">${!r.passed ? `<button class="btn" id="again">${job.kind === "new" ? "Read it again" : "Practice it (unpaid)"}</button>` : next ? `<a class="btn" href="#job/${next.id}">Next: ${esc(next.title)}</a>` : ""}<a class="btn alt" href="#shop">Back to the shop</a></div></div>`;
  if ($("again")) $("again").onclick = () => startJob(l.id);
  top();
}

/* ---------- real jobs ---------- */
function field(tid) {
  const f = FIELD[tid], t = TRACKS.find(x => x.id === tid);
  if (!f || !G.fieldOpen(S, tid)) { location.hash = "#shop"; return; }
  const old = S.field[tid] || { text: "", ticks: f.list.map(() => false), paid: 0 };
  main.innerHTML = `<div class="page work t-${tid}"><div class="jobtop"><a href="#shop">Back to the shop</a></div><p class="mute">Real job for ${esc(t.name)}</p><h1>${esc(f.title)}</h1><p>${esc(f.brief)}</p>
  <label for="ft">Your work</label><textarea id="ft" rows="9" maxlength="8000">${raw(old.text)}</textarea>
  <p class="mute" id="draft">Your text is saved as you type. Ticks are saved and paid when you press Save my work.</p>
  <details class="fold"><summary>See a sample</summary><p class="eg">${esc(f.sample)}</p></details>
  <fieldset><legend>Check it yourself</legend><p class="mute">The game can’t read your work, so be a fair boss. Each tick pays ${usd(Math.round(G.FIELD_PAY * (1 + S.premises * 0.1) / 4))}.</p>${f.list.map((x, i) => `<label class="tick"><input type="checkbox" data-i="${i}"${old.ticks[i] ? " checked" : ""}><span>${esc(x)}</span></label>`).join("")}</fieldset>
  <div class="row"><button class="btn" id="fdone">Save my work</button><button class="btn alt" id="fcopy">Copy my work</button></div><p id="fmsg" role="status"></p></div>`;
  $("ft").oninput = () => {
    S.field[tid] = { ...(S.field[tid] || old), text: $("ft").value }; save();
    if (!saveOk) $("draft").textContent = "This browser is not saving your text. Copy it before you leave.";
  };
  $("fdone").onclick = () => {
    const text = $("ft").value.trim(), ticks = [...main.querySelectorAll("[data-i]")].map(x => x.checked);
    if (text.length < 40 && ticks.some(Boolean)) { $("fmsg").textContent = "Write at least a few lines above, then tick what you did."; return; }
    const n = G.finishField(S, tid, text, ticks, today()); save();
    $("fmsg").textContent = n ? `Saved. ${usd(n)} went into the cash box.` : "Saved.";
  };
  $("fcopy").onclick = async () => { try { await navigator.clipboard.writeText($("ft").value); $("fmsg").textContent = "Copied."; } catch (_) { $("ft").select(); $("fmsg").textContent = "Your browser blocked copying. The text is selected, so copy it by hand."; } };
  top();
}

/* ---------- skills ---------- */
function skills() {
  const rows = G.LESSONS.map(l => ({ l, r: S.lessons[l.id] })).filter(x => x.r && x.r.asked);
  const right = rows.reduce((n, x) => n + x.r.right, 0), asked = rows.reduce((n, x) => n + x.r.asked, 0), st = G.streak(S, today());
  const weak = rows.filter(x => x.r.right / x.r.asked < 0.75).sort((a, b) => a.r.right / a.r.asked - b.r.right / b.r.asked).slice(0, 3);
  main.innerHTML = `<div class="page"><h1>What ${esc(S.name)} knows</h1><p>${Math.round(G.mastery(S) * 100)}% mastery overall. ${asked ? `Right first time on ${right} of ${asked} tasks.` : "Finish a job to start the record."} ${st ? `Working ${plural(st, "day")} in a row.` : ""}</p>
  ${TRACKS.map(t => { const m = G.trackMastery(S, t.id); return `<section class="skill t-${t.id}"><div class="skillhead"><h2>${esc(t.name)}</h2><b>${Math.round(m * 100)}%</b></div>${bar(m, t.name + " mastery")}<ul>${G.LESSONS.filter(l => l.track === t.id).map(l => { const n = G.level(S, l.id); return `<li><span>${esc(l.title)}</span><span class="lv">${G.LEVELS[n]} ${stars(n, false)}</span></li>`; }).join("")}</ul></section>`; }).join("")}
  <h2>Worth another look</h2>${weak.length ? `<ul class="plain">${weak.map(x => `<li><a href="#job/${x.l.id}">${esc(x.l.title)}</a> <span class="mute">right first time on ${x.r.right} of ${x.r.asked}</span></li>`).join("")}</ul>` : `<p>${asked ? "Nothing stands out. Skills under 75% right first time show up here." : "Skills under 75% right first time will show up here."}</p>`}
  <h2>The books</h2>${S.log.length ? `<div class="scroll"><table><thead><tr><th>Day</th><th>What</th><th class="n">Amount</th></tr></thead><tbody>${S.log.slice(0, 15).map(x => `<tr><td>${dateText(x.day)}</td><td>${esc(x.text)}</td><td class="n">${usd(x.amount)}</td></tr>`).join("")}</tbody></table></div><p class="mute">Earned in total: ${usd(S.earned)}</p>` : "<p>No entries yet. The first job starts the page.</p>"}</div>`;
}

/* ---------- upgrades ---------- */
function upgrades() {
  const p = G.PREMISES[S.premises], n = G.PREMISES[S.premises + 1];
  const row = (x, id) => { const have = S.extras.includes(id); return `<li><span><b>${x.name}</b><span class="mute">${x.text}</span></span>${have ? "<span class=\"have\">Yours</span>" : `<button class="btn small" data-buy="${id}"${S.cash < x.cost ? " disabled" : ""}>${S.cash < x.cost ? `${usd(x.cost - S.cash)} short` : `Buy for ${usd(x.cost)}`}</button>`}</li>`; };
  main.innerHTML = street(S.premises ? "happy" : "ok") + `<div class="page"><h1>Grow the business</h1><h2>Premises</h2><p>Now: ${p.name.toLowerCase()}. ${p.text}</p><ul class="buy">${n ? row(n, "premises") : "<li><span><b>Top of the street</b><span class=\"mute\">There is nowhere bigger to move.</span></span></li>"}</ul>
  <h2>For the shop</h2><ul class="buy">${G.EXTRAS.map(e => row(e, e.id)).join("")}</ul></div>`;
}

/* ---------- settings ---------- */
function settings() {
  main.innerHTML = `<div class="page"><h1>Settings</h1>
  <form id="nameform"><label for="nm">Name on the sign</label><div class="row"><input id="nm" maxlength="12" value="${raw(S.name)}" autocomplete="off"><button class="btn">Save name</button></div></form>
  <h2>Your saved game</h2><p>The game is saved only in this browser. Download a backup to move it to another device or to be safe.</p>
  <div class="row"><button class="btn" id="dl">Download backup</button><label class="btn alt file">Restore backup<input type="file" id="up" accept="application/json,.json"></label></div>
  <h2>Start over</h2><p>This deletes the shop, the cash and all mastery in this browser.</p><button class="btn danger" id="wipe">Delete this game</button><p id="msg" role="status"></p><p class="mute">Version ${VERSION}</p></div>`;
  const msg = t => { $("msg").textContent = t; };
  $("nameform").onsubmit = e => { e.preventDefault(); S.name = G.cleanName($("nm").value); $("nm").value = S.name; save(); msg("Name saved."); };
  $("dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(G.pack(S), null, 1)], { type: "application/json" })); a.download = `ottos-odd-jobs-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); msg("Backup downloaded."); };
  $("up").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; let s = null; try { s = G.unpack(JSON.parse(await f.text()), today()); } catch (_) {} if (!s) return msg("That file was edited or is not a backup from this game. Nothing changed."); if (!confirm("Replace the game in this browser with the backup?")) return; S = s; job = null; save(); settings(); $("msg").textContent = "Backup restored."; };
  $("wipe").onclick = () => { if (!confirm("Delete this game? This can’t be undone.")) return; S = G.fresh(today()); job = null; save(); location.hash = "#shop"; };
}

/* ---------- moving around ---------- */
function route() {
  const [v, id] = (location.hash.slice(1) || "shop").split("/");
  document.querySelectorAll("#nav a").forEach(a => { const on = a.hash === "#" + v; on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  document.body.classList.toggle("busy", v === "job");
  newDay();
  if (v === "job") return startJob(id);
  if (v === "field") return field(id);
  ({ skills, upgrades, settings }[v] || shop)(); scrollTo(0, 0);
}
addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.paidTo !== today() && !/^#(job|field)/.test(location.hash)) route(); });
/* Another tab saved: take its copy so the two never overwrite each other. */
addEventListener("storage", e => { if (e.key !== KEY || !e.newValue) return; try { S = G.unpack(JSON.parse(e.newValue), today()) || S; } catch (_) {} if (!/^#(job|field)/.test(location.hash)) route(); });
const tb = $("theme"), root = document.documentElement, label = () => { const n = root.dataset.theme === "light" ? "Dark" : "Light"; tb.textContent = n; tb.setAttribute("aria-label", n + " mode"); };
tb.onclick = () => { root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light"; try { localStorage.setItem("ooj-theme", root.dataset.theme); } catch (_) {} label(); };
label(); route();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
