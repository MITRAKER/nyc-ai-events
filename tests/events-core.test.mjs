// Tests for events-core.js, the rules the page, the assistant and the bridge share.
// Run from the site folder:  node --test tests/events-core.test.mjs
// These run in Node with no browser: the core touches no document, storage or network.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ev, conf, by, matches, toFilter, fromFilter, eventFor, wordsOf, isDay, addDays, periodSpan, search, communities,
  brief, detail, today, WORDS,
} from "../events-core.js";

// A fixed "now" in New York time, so the answers do not change with the clock.
const NOW = "2026-12-23T12:00";
const DAY = "2026-12-23";

test("every event has an ID of its own, a start, an end and a link", () => {
  const ids = new Set();
  for (const e of [...ev, ...conf]) {
    assert.match(e.id, /^[A-Za-z0-9-]{3,120}$/, e.n);
    assert.ok(!ids.has(e.id) || by[e.id] === e, `two events share the ID ${e.id}`);
    ids.add(e.id);
    assert.ok(e.s <= e.e, `${e.n} ends before it starts`);
    assert.match(e.u, /^https:\/\//, e.n);
  }
  assert.ok(ev.length > 100);
});

test("a span is counted from today, and a week runs Monday to Sunday", () => {
  // 2026-12-23 is a Wednesday.
  assert.deepEqual(periodSpan("today", DAY), ["2026-12-23", "2026-12-23"]);
  assert.deepEqual(periodSpan("tomorrow", DAY), ["2026-12-24", "2026-12-24"]);
  assert.deepEqual(periodSpan("this_week", DAY), ["2026-12-23", "2026-12-27"]);
  assert.deepEqual(periodSpan("this_weekend", DAY), ["2026-12-26", "2026-12-27"]);
  assert.deepEqual(periodSpan("next_week", DAY), ["2026-12-28", "2027-01-03"]);
  assert.deepEqual(periodSpan("this_month", DAY), ["2026-12-23", "2026-12-31"]);
  assert.deepEqual(periodSpan("next_month", DAY), ["2027-01-01", "2027-01-31"]);
  assert.equal(periodSpan("any_time", DAY), null);
  assert.equal(periodSpan(undefined, DAY), null);
  // On a Saturday the weekend starts today; on a Sunday it is today only.
  assert.deepEqual(periodSpan("this_weekend", "2026-12-26"), ["2026-12-26", "2026-12-27"]);
  assert.deepEqual(periodSpan("this_weekend", "2026-12-27"), ["2026-12-27", "2026-12-27"]);
  assert.deepEqual(periodSpan("this_week", "2026-12-27"), ["2026-12-27", "2026-12-27"]);
  assert.deepEqual(periodSpan("next_week", "2026-12-27"), ["2026-12-28", "2027-01-03"]);
  // February in a year that is not a leap year, and the turn of the year.
  assert.deepEqual(periodSpan("next_month", "2027-01-31"), ["2027-02-01", "2027-02-28"]);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("a search with no filters gives today's date and the next events, earliest first", () => {
  const r = search({}, NOW);
  assert.equal(r.today.date, DAY);
  assert.match(r.today.weekday, /^Wed, Dec 23, 2026$/);
  assert.equal(r.from_date, DAY);
  assert.equal(r.events.length, 10);
  assert.ok(r.total >= r.events.length);
  assert.equal(r.more, r.total - 10);
  for (let i = 1; i < r.events.length; i += 1) {
    assert.ok(r.events[i - 1].date <= r.events[i].date);
  }
  for (const e of r.events) {
    assert.ok(e.date >= DAY, `${e.name} starts before today`);
    assert.ok(by[e.event_id], `${e.event_id} is not on the list`);
    assert.match(e.when, /\b20\d\d\b/, "each date carries its year");
  }
  // Events that began earlier and are still open come apart from the ones that start.
  for (const e of r.already_open) {
    assert.ok(by[e.event_id].s < DAY && by[e.event_id].e >= NOW);
  }
});

test("a search never returns an event that is over", () => {
  const late = "2027-03-01T09:00";
  const r = search({limit: 25}, late);
  for (const e of [...r.events, ...r.already_open]) {
    assert.ok(by[e.event_id].e >= late, `${e.name} is over`);
  }
  // A from_date in the past is moved up to today.
  assert.equal(search({from_date: "2020-01-01"}, NOW).from_date, DAY);
});

test("period, dates and pages narrow the search", () => {
  const jan = search({period: "next_month", limit: 25}, NOW);
  assert.equal(jan.from_date, "2027-01-01");
  assert.equal(jan.to_date, "2027-01-31");
  assert.match(jan.dates, /Jan 1, 2027 to .*Jan 31, 2027/);
  assert.ok(jan.total > 0);
  for (const e of jan.events) {
    assert.ok(e.date >= "2027-01-01" && e.date <= "2027-01-31", e.name);
  }
  // A given date wins over the period.
  const one = search({period: "next_month", from_date: "2027-01-13", to_date: "2027-01-13"}, NOW);
  assert.equal(one.from_date, "2027-01-13");
  assert.equal(one.to_date, "2027-01-13");
  for (const e of one.events) {
    assert.equal(e.date, "2027-01-13");
  }
  // Page 2 carries on where page 1 stopped.
  const p1 = search({limit: 5}, NOW);
  const p2 = search({limit: 5, page: 2}, NOW);
  assert.equal(p1.events.length, 5);
  assert.ok(!p1.events.some(a => p2.events.some(b => b.event_id === a.event_id)));
  assert.deepEqual(p2.already_open, []);
});

test("a span with nothing in it still says what comes next", () => {
  const far = search({from_date: "2029-01-01", to_date: "2029-01-02"}, NOW);
  assert.equal(far.total, 0);
  assert.deepEqual(far.events, []);
  assert.ok(Array.isArray(far.next_after));
});

test("bad dates are refused with a reason and a field, and nothing else", () => {
  for (const [args, field] of [
    [{from_date: "next friday"}, "from_date"],
    [{to_date: "2027-13-40"}, "to_date"],
    [{from_date: "2027-02-01", to_date: "2027-01-01"}, "to_date"],
    [{to_date: "2020-01-01"}, "to_date"],
  ]) {
    const r = search(args, NOW);
    assert.equal(r.ok, false, JSON.stringify(args));
    assert.equal(r.field, field);
    assert.equal(typeof r.reason, "string");
    assert.equal(r.events, undefined);
  }
  assert.ok(isDay("2027-01-31"));
  assert.ok(!isDay("2027-1-31"));
  assert.ok(!isDay("tomorrow"));
});

test("the assistant's filter words mean what the page's chips mean", () => {
  assert.deepEqual(toFilter({}), {line: "all", hack: "", pres: "", nopaid: false, online: false, picks: false, nofull: false});
  assert.deepEqual(toFilter({kind: "meet_founders", hackathons: "cash_prizes", present_slot: "demo", free_only: true}),
    {line: "b", hack: "cash", pres: "demo", nopaid: true, online: false, picks: false, nofull: false});
  // A word the schema does not offer changes nothing.
  assert.equal(toFilter({kind: "everything"}).line, "all");
  const free = search({free_only: true, limit: 25}, NOW);
  for (const e of free.events) {
    const c = by[e.event_id].c;
    assert.ok(!c || c[0] === 0, `${e.name} costs money`);
  }
  const hacks = search({hackathons: "all_hackathons", limit: 25}, NOW);
  for (const e of [...hacks.events, ...hacks.already_open]) {
    assert.ok(e.hackathon_prizes, `${e.name} is not a hackathon`);
  }
  const online = search({online_only: true, limit: 25}, NOW);
  for (const e of online.events) {
    assert.match(e.where, /online/i);
  }
  const both = search({kind: "both", limit: 25}, NOW);
  for (const e of both.events) {
    assert.equal(e.kind, "See projects and meet founders");
  }
  assert.deepEqual(wordsOf("  AI  Agents "), ["ai", "agents"]);
  const words = search({text: "hackathon", limit: 25}, NOW);
  for (const e of words.events) {
    assert.ok(matches(by[e.event_id], toFilter({}), ["hackathon"]));
  }
});

test("conferences can be listed with the events, alone or not at all", () => {
  const only = search({conferences: "only", limit: 25}, NOW);
  for (const e of only.events) {
    assert.equal(e.conference, true);
  }
  const none = search({conferences: "hide", limit: 25}, NOW);
  for (const e of none.events) {
    assert.equal(e.conference, undefined);
  }
  assert.deepEqual(WORDS.conferences, ["with_events", "only", "hide"]);
});

test("a card for the assistant holds only what the public page shows", () => {
  const e = ev.find(x => x.e >= NOW);
  const b = brief(e, NOW);
  assert.deepEqual(Object.keys(b).filter(k => !["event_id", "name", "when", "date", "end_date", "kind", "where", "price", "getting_in", "about",
    "hackathon_prizes", "present_your_work", "top_pick", "full", "conference", "link"].includes(k)), []);
  assert.ok(b.about.length <= 171);
  const d = detail(e, NOW);
  assert.equal(d.about, e.what);
  assert.equal(d.over, false);
  assert.match(d.starts, /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  assert.deepEqual(Object.keys(today(NOW)), ["date", "weekday", "time", "time_zone"]);
});

test("communities come with their next event, and a search narrows them", () => {
  const all = communities(NOW);
  assert.equal(all.today.date, DAY);
  assert.ok(all.with_events_now.length > 0);
  for (const c of all.with_events_now) {
    assert.ok(c.upcoming_events > 0);
    assert.ok(by[c.next_event.event_id]);
    assert.ok(c.next_event.date >= DAY);
    assert.match(c.link, /^https:\/\//);
  }
  const some = communities(NOW, all.with_events_now[0].name.split(" ")[0]);
  assert.ok(some.with_events_now.length >= 1);
  assert.ok(some.with_events_now.length <= all.with_events_now.length);
  assert.deepEqual(communities(NOW, "zzzz-no-such-host").with_events_now, []);
});

test("every result fits in what one tool answer may hold", () => {
  for (const r of [search({limit: 25}, NOW), search({conferences: "only", limit: 25}, NOW), communities(NOW)]) {
    assert.ok(JSON.stringify(r).length < 64000);
  }
});

test("an event is found by its ID, its link or its exact name, and never by a guess", () => {
  const e = ev.find((x) => ev.filter((y) => y.n === x.n).length === 1 && ev.filter((y) => y.u === x.u).length === 1);
  assert.equal(eventFor(e.id), e);
  assert.equal(eventFor(e.u), e);
  // The same page written another way: another scheme, "www.", a query and a fragment.
  assert.equal(eventFor("http://www." + e.u.replace(/^https:\/\/(www\.)?/, "") + "/?utm_source=chat#top"), e);
  assert.equal(eventFor(e.n.toUpperCase()), e);
  assert.equal(eventFor("  " + e.n + "  "), e);
  // Part of a name could fit several events, so it finds none.
  assert.equal(eventFor(e.n.slice(0, Math.max(3, e.n.length - 4))), null);
  for (const nothing of ["", "   ", null, undefined, 7, "no-such-event", "constructor", "__proto__", "toString"]) {
    assert.equal(eventFor(nothing), null, String(nothing));
  }
  // A name or a link that two events share points to neither.
  const names = new Map();
  // One event can be on both lists, so count each ID once.
  for (const x of Object.values(by)) {
    names.set(x.n, (names.get(x.n) || 0) + 1);
  }
  for (const [name, count] of names) {
    if (count > 1) {
      assert.equal(eventFor(name), null, name);
    }
  }
});

test("search words lose the punctuation around them", () => {
  assert.deepEqual(wordsOf('  "Demo, night":  (NYC)!  '), ["demo", "night", "nyc"]);
  assert.deepEqual(wordsOf("C++ C# $5K 50% café"), ["c++", "c#", "$5k", "50%", "cafe"]);
  assert.deepEqual(wordsOf("... -- ??"), []);
  assert.deepEqual(wordsOf(undefined), []);
  const plain = search({text: "hackathon"}, NOW).total;
  assert.ok(plain > 0);
  assert.equal(search({text: '"hackathon",'}, NOW).total, plain);
});

test("the page reports its filters in the same words the tools take", () => {
  for (const kind of WORDS.kind) {
    for (const hackathons of WORDS.hackathons) {
      for (const present_slot of WORDS.present_slot) {
        const asked = {kind, hackathons, present_slot, free_only: true, online_only: false, top_picks_only: true, hide_full: false};
        assert.deepEqual(fromFilter(toFilter(asked)), asked);
      }
    }
  }
  assert.deepEqual(fromFilter(toFilter({})), {
    kind: "any", hackathons: "no_filter", present_slot: "no_filter",
    free_only: false, online_only: false, top_picks_only: false, hide_full: false,
  });
});
