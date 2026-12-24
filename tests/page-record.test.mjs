// Tests for page-record.js, which keeps what the page's own code really did.
// Run from the site folder:  node --test tests/page-record.test.mjs
// These run in Node with no browser: the record touches no document, storage or network.
// The last tests put the record inside review-gate.js, as site-actions.js does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PageRecord } from "../page-record.js";
import { ReviewGate } from "../review-gate.js";

/**
 * Give the kinds and actions of some entries, for a short comparison.
 *
 * :param entries: Entries of a record.
 * :return: One "kind action" text for each entry.
 */
function shape(entries) {
  return entries.map(entry => `${entry.kind} ${entry.action}`);
}

test("watch() gives a copy with the same fields, and leaves the definition as it was", () => {
  const record = new PageRecord();
  const execute = () => ({ok: true});
  const review = () => ({ok: true});
  const definition = {name: "add_item", description: "Adds an item.", effect: "write", inputSchema: {type: "object"}, review, execute};
  const watched = record.watch(definition);
  assert.notEqual(watched, definition);
  assert.equal(definition.execute, execute, "the definition itself was changed");
  assert.equal(definition.review, review, "the definition itself was changed");
  assert.deepEqual(
    [watched.name, watched.description, watched.effect, watched.inputSchema],
    [definition.name, definition.description, definition.effect, definition.inputSchema],
  );
  assert.notEqual(watched.execute, execute);
  assert.notEqual(watched.review, review);
  assert.ok(!Object.hasOwn(record.watch({name: "x", execute}), "review"), "an action with no check got one");
});

test("a run is recorded with its action, effect, arguments, result and time", () => {
  const record = new PageRecord();
  const watched = record.watch({name: "add_item", effect: "write", execute: args => ({ok: true, added: args.id})});
  const before = Date.now();
  watched.execute({id: "a"}, {requestId: "request-1"});
  const entries = record.take();
  assert.equal(entries.length, 1);
  const {at, ...rest} = entries[0];
  assert.deepEqual(rest, {kind: "ran", action: "add_item", effect: "write", arguments: {id: "a"}, result: {ok: true, added: "a"}});
  assert.ok(at >= before && at <= Date.now());
});

test("the action's own code gets the arguments and the context it was called with", () => {
  const record = new PageRecord();
  const got = [];
  const watched = record.watch({name: "x", execute: (args, context) => got.push([args, context])});
  const args = {id: "a"};
  const context = {requestId: "request-7"};
  watched.execute(args, context);
  assert.equal(got[0][0], args);
  assert.equal(got[0][1], context);
});

test("a result that is not a promise stays one, and is the action's own object", () => {
  const record = new PageRecord();
  const result = {ok: true, list: [1, 2]};
  const watched = record.watch({name: "x", execute: () => result});
  assert.equal(watched.execute({}), result);
  assert.equal(record.take().length, 1);
});

test("a promise is recorded when it resolves, and gives the same value", async () => {
  const record = new PageRecord();
  let finish = null;
  const result = {ok: true};
  const watched = record.watch({name: "x", execute: () => new Promise(resolve => {
    finish = resolve;
  })});
  const pending = watched.execute({});
  assert.equal(typeof pending.then, "function");
  assert.equal(record.entries.length, 0, "the run was recorded before it finished");
  finish(result);
  assert.equal(await pending, result);
  assert.deepEqual(shape(record.take()), ["ran x"]);
});

test("a run that throws is recorded with the error, and throws the same error", async () => {
  const record = new PageRecord();
  const broken = new Error("The list is locked.");
  const now = record.watch({name: "now", execute: () => {
    throw broken;
  }});
  const later = record.watch({name: "later", execute: async () => {
    throw broken;
  }});
  assert.throws(() => now.execute({id: "a"}), error => error === broken);
  await assert.rejects(later.execute({id: "b"}), error => error === broken);
  const entries = record.take();
  assert.deepEqual(shape(entries), ["ran now", "ran later"]);
  for (const entry of entries) {
    assert.equal(entry.error, "The list is locked.");
    assert.ok(!Object.hasOwn(entry, "result"));
  }
});

test("the record keeps copies, so a later change cannot change it", () => {
  const record = new PageRecord();
  const result = {ok: true, names: ["Apple"]};
  const args = {tags: ["x"]};
  const watched = record.watch({name: "x", execute: given => {
    // Even the action's own code cannot change what the call was given.
    given.tags.push("changed inside");
    return result;
  }});
  watched.execute(args);
  result.names.push("changed after");
  const [entry] = record.take();
  assert.deepEqual(entry.arguments, {tags: ["x"]});
  assert.deepEqual(entry.result, {ok: true, names: ["Apple"]});
});

test("a result that is not plain data is kept as null, and the run still counts", () => {
  const record = new PageRecord();
  const loop = {};
  loop.self = loop;
  const watched = record.watch({name: "x", execute: () => loop});
  assert.equal(watched.execute({}), loop);
  const [entry] = record.take();
  assert.equal(entry.kind, "ran");
  assert.equal(entry.result, null);
  assert.equal(PageRecord.copy(undefined), undefined);
});

test("an action that names no effect is recorded as a write, and a read as a read", () => {
  const record = new PageRecord();
  record.watch({name: "plain", execute: () => 1}).execute({});
  record.watch({name: "look", effect: "read", execute: () => 1}).execute({});
  record.watch({name: "final", effect: "irreversible", execute: () => 1}).execute({});
  assert.deepEqual(record.take().map(entry => entry.effect), ["write", "read", "irreversible"]);
});

test("a check that refuses is recorded as refused, and a check that agrees is not", async () => {
  const record = new PageRecord();
  const refusal = {ok: false, reason: "That item is sold out.", field: "id"};
  const answers = {a: refusal, b: {ok: true, item: "Pear"}, c: null};
  const watched = record.watch({name: "add_item", effect: "write", review: args => answers[args.id], execute: () => ({ok: true})});
  assert.equal(watched.review({id: "a"}), refusal, "the check's own answer was changed");
  assert.equal(watched.review({id: "b"}), answers.b);
  assert.equal(watched.review({id: "c"}), null);
  const later = record.watch({name: "later", review: async () => refusal, execute: () => ({ok: true})});
  assert.equal(await later.review({id: "d"}), refusal);
  const entries = record.take();
  assert.deepEqual(shape(entries), ["refused add_item", "refused later"]);
  assert.deepEqual(entries[0].arguments, {id: "a"});
  assert.deepEqual(entries[0].result, refusal);
  assert.notEqual(entries[0].result, refusal, "the record holds the check's own object, not a copy");
});

test("a result that says ok false is still a run: the record does not judge it", () => {
  const record = new PageRecord();
  record.watch({name: "x", execute: () => ({ok: false, reason: "Too late."})}).execute({});
  const [entry] = record.take();
  assert.equal(entry.kind, "ran");
  assert.deepEqual(entry.result, {ok: false, reason: "Too late."});
});

test("wrap() hands the runtime's register the watched definition", () => {
  const record = new PageRecord();
  const registered = [];
  const register = record.wrap(definition => {
    registered.push(definition);
    return "registered";
  });
  assert.equal(register({name: "x", effect: "read", execute: () => ({ok: true})}), "registered");
  registered[0].execute({});
  assert.deepEqual(shape(record.take()), ["ran x"]);
});

test("note() keeps what the site adds, in order with the runs, and stamps the time", () => {
  const record = new PageRecord();
  const watched = record.watch({name: "x", execute: () => ({ok: true})});
  watched.execute({});
  const kept = record.note({kind: "answer", action: "x", answer: "no"});
  record.note({kind: "answer", action: "x", answer: "yes", at: 5});
  watched.execute({});
  const entries = record.take();
  assert.deepEqual(entries.map(entry => entry.kind), ["ran", "answer", "answer", "ran"]);
  assert.equal(entries[1], kept);
  assert.equal(typeof kept.at, "number");
  assert.equal(entries[2].at, 5, "an entry's own time was replaced");
});

test("take() gives the entries oldest first and starts an empty record", () => {
  const record = new PageRecord();
  for (const name of ["one", "two", "three"]) {
    record.watch({name, execute: () => 1}).execute({});
  }
  assert.deepEqual(record.take().map(entry => entry.action), ["one", "two", "three"]);
  assert.deepEqual(record.take(), []);
});

test("a record keeps only its newest entries", () => {
  const record = new PageRecord({most: 3});
  for (let count = 1; count <= 5; count++) {
    record.note({kind: "ran", action: `run-${count}`});
  }
  assert.deepEqual(record.take().map(entry => entry.action), ["run-3", "run-4", "run-5"]);
  assert.equal(new PageRecord().most, PageRecord.MOST);
});

test("two records share nothing, and the page has one of its own", () => {
  const one = new PageRecord();
  const other = new PageRecord();
  one.note({kind: "ran", action: "x"});
  assert.equal(other.take().length, 0);
  assert.ok(PageRecord.page instanceof PageRecord);
});

/**
 * Build a gate with a record inside it, as site-actions.js does, and one write action.
 *
 * :param options: answer, what the card resolves to; review, the site's own check.
 * :return: record, ran (what the action's own code was given), and run, which calls the
 *   action as the runtime does.
 */
function gated(options) {
  const record = new PageRecord();
  const ran = [];
  const gate = new ReviewGate({
    origin: "https://events.example",
    ask: async () => options.answer,
    onDecision: entry => record.note({kind: "answer", action: entry.action, answer: entry.answer}),
  });
  const registered = [];
  const register = definition => gate.wrap(registered.push.bind(registered))(record.watch(definition));
  register({
    name: "add_item",
    effect: "write",
    ...(options.review && {review: options.review}),
    execute: async args => {
      ran.push(args);
      return {ok: true, added: args.id};
    },
  });
  return {
    record,
    ran,
    run: args => registered[0].execute(args, {requestId: "request-1"}),
  };
}

test("inside the gate, a no leaves no run in the record: only the answer", async () => {
  const set = gated({answer: false});
  const result = await set.run({id: "a"});
  assert.equal(result.declined, true);
  assert.equal(set.ran.length, 0);
  const entries = set.record.take();
  assert.deepEqual(shape(entries), ["answer add_item"]);
  assert.equal(entries[0].answer, "no");
});

test("inside the gate, a yes leaves the answer and then the run", async () => {
  const set = gated({answer: true});
  assert.deepEqual(await set.run({id: "a"}), {ok: true, added: "a"});
  const entries = set.record.take();
  assert.deepEqual(shape(entries), ["answer add_item", "ran add_item"]);
  assert.equal(entries[0].answer, "yes");
  assert.deepEqual(entries[1].result, {ok: true, added: "a"});
});

test("inside the gate, a call the site's check refuses leaves a refusal and no run", async () => {
  const set = gated({answer: true, review: () => ({ok: false, reason: "That item is sold out."})});
  assert.deepEqual(await set.run({id: "a"}), {ok: false, reason: "That item is sold out."});
  assert.equal(set.ran.length, 0);
  assert.deepEqual(shape(set.record.take()), ["refused add_item"]);
});

test("inside the gate, a check that refuses after the yes leaves the refusal and the answer \"changed\"", async () => {
  let looks = 0;
  const set = gated({answer: true, review: () => {
    looks += 1;
    return looks === 1 ? {ok: true, item: "Pear"} : {ok: false, reason: "That item is sold out."};
  }});
  assert.equal((await set.run({id: "a"})).ok, false);
  assert.equal(set.ran.length, 0);
  const entries = set.record.take();
  assert.deepEqual(shape(entries), ["refused add_item", "answer add_item"]);
  assert.equal(entries[1].answer, "changed");
});
