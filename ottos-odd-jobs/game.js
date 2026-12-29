/* The rules of the game. No screen code here, so the tests can run it. */
import { TRACKS, FIELD, makeTracks } from "./content.js";

export const MAX_LEVEL = 4;
export const LEVELS = ["New", "Learned", "Practiced", "Solid", "Mastered"];
export const PASS = 0.6;
const WAIT = [0, 1, 3, 7, 21];          // days until a repeat visit, by level
export const FIELD_PAY = 300;
export const RATE = 5;                  // dollars a day, per level of mastery
export const PREMISES = [
  { name: "Folding table", cost: 0, text: "Where every empire begins." },
  { name: "Market stall", cost: 250, text: "A roof, sort of. All jobs pay 10% more." },
  { name: "Garage", cost: 800, text: "A door that locks. All jobs pay 20% more." },
  { name: "Corner shop", cost: 2000, text: "A real window on the street. All jobs pay 30% more." },
  { name: "Studio building", cost: 4500, text: "Upstairs! All jobs pay 40% more." },
];
export const EXTRAS = [
  { id: "plant", name: "Big plant", cost: 80, text: "He will remember to water it." },
  { id: "open", name: "Open sign", cost: 150, text: "Glows at night." },
  { id: "cat", name: "Shop cat", cost: 220, text: "In charge of morale." },
  { id: "lights", name: "String lights", cost: 300, text: "The whole street looks better." },
  { id: "bike", name: "Delivery bike", cost: 450, text: "One basket, no gears." },
  { id: "robot", name: "Robot helper", cost: 900, text: "Carries boxes. Asks before it pays for anything." },
];
export const LESSONS = TRACKS.flatMap(t => t.lessons.map((l, n) => ({ ...l, track: t.id, n })));
/* The same lesson as this save tells it: its own names and numbers. */
let dealt = { seed: 0, byId: Object.fromEntries(LESSONS.map(l => [l.id, l])) };
export function lessonFor(s, id) {
  if (dealt.seed !== s.seed) dealt = { seed: s.seed, byId: Object.fromEntries(makeTracks(s.seed).flatMap(t => t.lessons.map((l, n) => [l.id, { ...l, track: t.id, n }]))) };
  return dealt.byId[id];
}
export const lessonById = Object.fromEntries(LESSONS.map(l => [l.id, l]));

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toUTC = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const addDays = (k, n) => new Date(toUTC(k) + n * 864e5).toISOString().slice(0, 10);

export const fresh = (today, seed = 1 + Math.floor(Math.random() * 1e9)) => ({ v: 1, seed, name: "Otto", met: false, cash: 0, earned: 0, premises: 0, extras: [], lessons: {}, field: {}, days: {}, log: [], paidTo: today });

const num = (x, d = 0) => (Number.isFinite(x) && x >= 0 ? x : d);
const isDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
/* Rebuilds a save from storage or a backup file, keeping only what the game understands. */
export function clean(raw, today) {
  const s = fresh(today, 0);
  if (!raw || typeof raw !== "object" || raw.v !== 1) return null;
  s.seed = Math.floor(num(raw.seed)); s.name = cleanName(raw.name); s.met = !!raw.met;
  s.cash = num(raw.cash); s.earned = num(raw.earned);
  s.premises = Math.min(Math.floor(num(raw.premises)), PREMISES.length - 1);
  s.extras = EXTRAS.map(e => e.id).filter(id => Array.isArray(raw.extras) && raw.extras.includes(id));
  for (const l of LESSONS) {
    const r = raw.lessons && raw.lessons[l.id];
    if (r) s.lessons[l.id] = { level: Math.min(Math.floor(num(r.level)), MAX_LEVEL), due: isDay(r.due) ? r.due : today, plays: num(r.plays), right: num(r.right), asked: num(r.asked) };
  }
  for (const id of Object.keys(FIELD)) {
    const r = raw.field && raw.field[id];
    if (r) s.field[id] = { text: String(r.text || "").slice(0, 8000), ticks: FIELD[id].list.map((_, i) => !!(r.ticks && r.ticks[i])), paid: Math.min(num(r.paid), FIELD_PAY * 2) };
  }
  for (const [k, v] of Object.entries(raw.days || {})) if (isDay(k) && v) s.days[k] = { jobs: num(v.jobs), earned: num(v.earned) };
  s.log = (Array.isArray(raw.log) ? raw.log : []).filter(x => x && isDay(x.day)).slice(0, 60).map(x => ({ day: x.day, text: String(x.text).slice(0, 120), amount: Number.isFinite(x.amount) ? x.amount : 0 }));
  s.paidTo = isDay(raw.paidTo) ? raw.paidTo : today;
  return s;
}
/* A seal on every save, so a hand-edited one is refused. It stops casual cheating only:
   the code is public, so someone who reads it can still forge a seal. */
const sealOf = data => { let a = 0x811c9dc5, b = 0x01000193; for (const c of "odd-jobs|" + JSON.stringify(data)) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 16777619) >>> 0; b = Math.imul(b ^ n, 2246822519) >>> 0; } return a.toString(36) + "-" + b.toString(36); };
export const pack = s => ({ ...s, seal: sealOf(s) });
export function unpack(raw, today) {
  if (!raw || typeof raw !== "object") return null;
  const { seal, ...data } = raw;
  return seal === sealOf(data) ? clean(data, today) : null;
}
export const cleanName = n => String(n || "").replace(/[<>&"]/g, "").trim().slice(0, 12) || "Otto";

export const level = (s, id) => (s.lessons[id] ? s.lessons[id].level : 0);
export const isDue = (s, id, today) => { const l = s.lessons[id]; return !!l && l.level > 0 && l.level < MAX_LEVEL + 1 && l.due <= today; };
export const dueLessons = (s, today) => LESSONS.filter(l => isDue(s, l.id, today)).sort((a, b) => s.lessons[a.id].due.localeCompare(s.lessons[b.id].due));
export const isOpen = (s, l) => l.n === 0 || level(s, TRACKS.find(t => t.id === l.track).lessons[l.n - 1].id) > 0;
export const nextLesson = s => LESSONS.find(l => !level(s, l.id)) || null;
export const trackMastery = (s, tid) => { const xs = LESSONS.filter(l => l.track === tid); return xs.reduce((n, l) => n + level(s, l.id), 0) / (xs.length * MAX_LEVEL); };
export const mastery = s => LESSONS.reduce((n, l) => n + level(s, l.id), 0) / (LESSONS.length * MAX_LEVEL);
export const dailyIncome = s => LESSONS.reduce((n, l) => n + level(s, l.id), 0) * RATE;
export const fieldOpen = (s, tid) => LESSONS.filter(l => l.track === tid).every(l => level(s, l.id) > 0);
const bonus = s => 1 + s.premises * 0.1;

function pay(s, amount, text, today, job) {
  s.cash += amount; s.earned += amount;
  const d = s.days[today] || (s.days[today] = { jobs: 0, earned: 0 });
  d.earned += amount; if (job) d.jobs++;
  s.log.unshift({ day: today, text, amount }); s.log.length = Math.min(s.log.length, 60);
}

/* What kind of visit is this? It decides the questions, the pay and whether mastery can rise. */
export const visitKind = (s, id, today) => (!level(s, id) ? "new" : isDue(s, id, today) ? "repeat" : "practice");
export const PAY_SHARE = { new: 1, repeat: 0.7, practice: 0 };

export function pickTasks(lesson, kind, rnd = Math.random) {
  if (kind === "new") return lesson.tasks;
  return [...lesson.review, lesson.tasks[Math.floor(rnd() * lesson.tasks.length)]];
}

/* scores: one number per task. 1 = right first time, 0.5 = right on the second try, 0 = shown the answer. */
export function finishJob(s, id, kind, scores, today) {
  const l = lessonFor(s, id), score = scores.reduce((a, b) => a + b, 0) / scores.length;
  const r = s.lessons[id] || (s.lessons[id] = { level: 0, due: today, plays: 0, right: 0, asked: 0 });
  const before = r.level, passed = score >= PASS || scores.every(x => x > 0);
  r.plays++; r.asked += scores.length; r.right += scores.filter(x => x === 1).length;
  if (kind === "new" && passed) r.level = 1;
  if (kind === "repeat") r.level = passed ? Math.min(MAX_LEVEL, r.level + 1) : Math.max(1, r.level - 1);
  if (kind !== "practice") r.due = r.level ? addDays(today, passed ? WAIT[r.level] : 1) : today;
  const base = l.pay * PAY_SHARE[kind];
  const work = passed ? Math.round(base * score) : 0, perfect = kind !== "practice" && score === 1 ? Math.round(base * 0.25) : 0;
  const place = Math.round((work + perfect) * (bonus(s) - 1)), total = work + perfect + place;
  if (total) pay(s, total, `${l.client}: ${l.title}`, today, true);
  else { const d = s.days[today] || (s.days[today] = { jobs: 0, earned: 0 }); d.jobs++; }
  return { score, passed, before, after: r.level, due: r.due, work, perfect, place, total };
}

/* Mastered skills keep earning while you are away, for up to three days. */
export function collect(s, today) {
  const days = daysBetween(s.paidTo, today);
  if (days < 0) { s.paidTo = today; return 0; }
  if (!days) return 0;
  const n = Math.min(days, 3), amount = dailyIncome(s) * n;
  s.paidTo = today;
  if (amount) pay(s, amount, `Shop income, ${n} day${n > 1 ? "s" : ""}`, today, false);
  return amount;
}

/* A real-world job pays per ticked item. Ticking more later pays only the difference. */
export function finishField(s, tid, text, ticks, today) {
  const old = s.field[tid] ? s.field[tid].paid : 0;
  const worth = Math.round(FIELD_PAY * bonus(s) * ticks.filter(Boolean).length / ticks.length);
  const due = Math.max(0, worth - old);
  s.field[tid] = { text, ticks, paid: old + due };
  if (due) pay(s, due, `Real job: ${FIELD[tid].title}`, today, true);
  return due;
}

export function buy(s, what, today) {
  const isPlace = what === "premises", item = isPlace ? PREMISES[s.premises + 1] : EXTRAS.find(e => e.id === what);
  if (!item || s.cash < item.cost || (!isPlace && s.extras.includes(what))) return false;
  s.cash -= item.cost;
  if (isPlace) s.premises++; else s.extras.push(what);
  s.log.unshift({ day: today, text: `Bought: ${item.name}`, amount: -item.cost }); s.log.length = Math.min(s.log.length, 60);
  return true;
}

export function streak(s, today) {
  let k = s.days[today] && s.days[today].jobs ? today : addDays(today, -1), n = 0;
  while (s.days[k] && s.days[k].jobs) { n++; k = addDays(k, -1); }
  return n;
}

/* Marking. Returns { ok, off } where off is how many choices are wrong. */
export function mark(task, a) {
  if (task.t === "pick") return { ok: a === 0, off: a === 0 ? 0 : 1 };
  if (task.t === "order") { const off = task.s.filter((_, i) => a[i] !== i).length; return { ok: !off, off }; }
  if (task.t === "sort") { const off = task.i.filter((x, i) => a[i] !== x[1]).length; return { ok: !off, off }; }
  const off = task.o.filter((x, i) => !!a[i] !== x[1]).length; return { ok: !off, off };
}
