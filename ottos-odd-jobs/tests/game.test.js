import test from "node:test";
import assert from "node:assert/strict";
import { TRACKS, FIELD, makeTracks } from "../content.js";
import * as G from "../game.js";

const D = "2026-12-25";
const perfect = [1, 1, 1];

function complete(tracks) {
  const ids = new Set();
  for (const t of tracks) {
    assert.equal(FIELD[t.id].list.length, 4);
    for (const l of t.lessons) {
      assert.ok(!ids.has(l.id)); ids.add(l.id);
      assert.ok(l.client && l.ask && l.pay && l.read.length === 3, l.id);
      assert.equal(l.tasks.length, 3); assert.equal(l.review.length, 2);
      for (const k of [...l.tasks, ...l.review]) {
        assert.ok(k.q && k.h && k.w, l.id + k.q);
        if (k.t === "pick") { assert.equal(new Set(k.o).size, 4, k.q); assert.ok(G.mark(k, 0).ok); assert.ok(!G.mark(k, 1).ok); }
        else if (k.t === "order") { assert.ok(k.s.length >= 4); const n = k.learn; assert.ok(n && n.title && n.ask && n.idea.length, l.id + " needs a teaching page"); assert.equal(n.why.length, k.s.length, l.id); assert.equal(n.parts.length, k.s.length, l.id); assert.equal(n.eg.length, k.s.length + 1, l.id); assert.ok(G.mark(k, k.s.map((_, i) => i)).ok); }
        else if (k.t === "sort") { assert.ok(k.i.every(x => x[1] < k.b.length)); k.b.forEach((_, b) => assert.ok(k.i.some(x => x[1] === b), k.q)); }
        else { assert.ok(["multi", "build", "spot"].includes(k.t)); assert.ok(k.o.some(x => x[1]) && k.o.some(x => !x[1]), k.q); }
      }
    }
  }
  assert.equal(ids.size, 20);
}
test("every lesson is complete and every task can be answered", () => complete(TRACKS));
test("every deal of names and numbers holds up", () => {
  for (let seed = 1; seed <= 1500; seed++) {
    const t = makeTracks(seed), text = JSON.stringify(t);
    complete(t);
    assert.ok(!/undefined|NaN|\$\{|\[object/.test(text), "seed " + seed);
    assert.ok(!/\d\.\d{3,}/.test(text), "seed " + seed);
  }
  assert.deepEqual(makeTracks(7), makeTracks(7));
  const asks = new Set([1, 2, 3, 4, 5, 6].map(n => makeTracks(n)[1].lessons[1].ask + makeTracks(n)[0].lessons[0].client));
  assert.ok(asks.size > 1);
  assert.notEqual(G.fresh(D).seed, 0);
});
test("a new job pays, raises mastery and books a repeat visit", () => {
  const s = G.fresh(D, 0), r = G.finishJob(s, "basics-1", "new", perfect, D);
  assert.equal(r.total, 100); assert.equal(s.cash, 100); assert.equal(G.level(s, "basics-1"), 1);
  assert.equal(r.due, "2026-12-26"); assert.equal(G.visitKind(s, "basics-1", D), "practice");
  assert.equal(G.visitKind(s, "basics-1", "2026-12-26"), "repeat");
});
test("a failed first job pays nothing, unlocks nothing and can be redone for full pay", () => {
  const s = G.fresh(D, 0), r = G.finishJob(s, "basics-1", "new", [1, 0, 0], D);
  assert.equal(r.passed, false); assert.equal(r.total, 0); assert.equal(G.isOpen(s, G.lessonById["basics-2"]), false);
  assert.equal(G.visitKind(s, "basics-1", D), "new");
});
test("solving every task on the second try passes at half pay", () => {
  const s = G.fresh(D, 0), r = G.finishJob(s, "basics-1", "new", [0.5, 0.5, 0.5], D);
  assert.equal(r.passed, true); assert.equal(r.total, 40); assert.equal(G.level(s, "basics-1"), 1);
});
test("mastery needs spaced visits, and practice cannot farm it", () => {
  const s = G.fresh(D, 0); let day = D;
  G.finishJob(s, "basics-1", "new", perfect, day);
  assert.equal(G.finishJob(s, "basics-1", "practice", perfect, day).total, 0); assert.equal(G.level(s, "basics-1"), 1);
  for (let want = 2; want <= 4; want++) { day = s.lessons["basics-1"].due; assert.equal(G.visitKind(s, "basics-1", day), "repeat"); G.finishJob(s, "basics-1", "repeat", perfect, day); assert.equal(G.level(s, "basics-1"), want); }
  assert.equal(G.daysBetween(D, day), 11);
  day = s.lessons["basics-1"].due; G.finishJob(s, "basics-1", "repeat", [0, 0, 0], day); assert.equal(G.level(s, "basics-1"), 3);
});
test("shop income follows mastery and stops at three days", () => {
  const s = G.fresh(D, 0); G.finishJob(s, "basics-1", "new", perfect, D); const c = s.cash;
  assert.equal(G.collect(s, D), 0); assert.equal(G.collect(s, "2027-01-20"), 15); assert.equal(s.cash, c + 15);
  assert.equal(G.collect(s, "2027-01-20"), 0); assert.equal(G.collect(s, "2027-01-01"), 0);
});
test("buying needs cash and happens once", () => {
  const s = G.fresh(D, 0); assert.equal(G.buy(s, "cat", D), false); s.cash = 500;
  assert.ok(G.buy(s, "cat", D)); assert.equal(G.buy(s, "cat", D), false); assert.ok(G.buy(s, "premises", D)); assert.equal(s.cash, 30);
  assert.equal(G.finishJob(s, "basics-1", "new", perfect, D).total, 110);
});
test("real jobs pay only for new ticks", () => {
  const s = G.fresh(D, 0);
  assert.equal(G.finishField(s, "basics", "x", [true, true, false, false], D), 150);
  assert.equal(G.finishField(s, "basics", "x", [true, true, true, true], D), 150);
  assert.equal(G.finishField(s, "basics", "x", [true, true, true, true], D), 0);
});
test("streak counts back from today or yesterday", () => {
  const s = G.fresh(D, 0); s.days = { "2026-12-23": { jobs: 1 }, "2026-12-24": { jobs: 2 } };
  assert.equal(G.streak(s, D), 2); assert.equal(G.streak(s, "2026-12-27"), 0);
});
test("saves survive a round trip and bad ones are refused or repaired", () => {
  const s = G.fresh(D, 0); G.finishJob(s, "basics-1", "new", perfect, D);
  assert.deepEqual(G.clean(JSON.parse(JSON.stringify(s)), D), s);
  assert.equal(G.clean({ hello: 1 }, D), null); assert.equal(G.clean(null, D), null);
  const b = G.clean({ v: 1, name: "<img src=x>", cash: "lots", premises: 99, extras: ["cat", "yacht"], lessons: { "basics-1": { level: 77 } }, log: [null] }, D);
  assert.equal(b.cash, 0); assert.equal(b.premises, 4); assert.deepEqual(b.extras, ["cat"]); assert.equal(b.lessons["basics-1"].level, 4); assert.ok(!/[<>]/.test(b.name));
});
test("an edited backup is refused", () => {
  const s = G.fresh(D, 0); G.finishJob(s, "basics-1", "new", perfect, D);
  const file = JSON.parse(JSON.stringify(G.pack(s), null, 4));
  assert.deepEqual(G.unpack(file, D), s);
  assert.equal(G.unpack({ ...file, cash: 999999 }, D), null);
  assert.equal(G.unpack(s, D), null);
  assert.equal(G.unpack(null, D), null);
});
test("the right answer cannot be guessed by picking the longest one", () => {
  for (let seed = 0; seed <= 1500; seed++) {
    const ks = makeTracks(seed).flatMap(t => t.lessons.flatMap(l => [...l.tasks, ...l.review])).filter(k => k.t === "pick");
    const long = ks.filter(k => k.o.slice(1).every(x => x.length <= k.o[0].length));
    assert.ok(long.length / ks.length <= 0.3, "seed " + seed);
  }
});
