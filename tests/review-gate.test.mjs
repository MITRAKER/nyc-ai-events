// Tests for review-gate.js, which shows the visitor each change before it runs.
// Run from the site folder:  node --test tests/review-gate.test.mjs
// These run in Node with no browser: the gate touches no document, storage or network.
// The card is a plain function here, so each test decides what the visitor answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { ReviewGate } from "../review-gate.js";

const ORIGIN = "https://events.example";

/**
 * Build a gate, one write action and a record of what happened.
 *
 * :param options: answer, what the card resolves to (default true); review, the site's
 *   own check; allow, the visitor's choice not to be asked; timeoutMs for the action.
 * :return: gate, definition, run (calls the gated action), and the lists asked, ran and
 *   told.
 */
function setup(options = {}) {
  const asked = [];
  const ran = [];
  const told = [];
  const gate = new ReviewGate({
    origin: ORIGIN,
    ask: Object.hasOwn(options, "ask") ? options.ask : async (proposal, found, signal) => {
      asked.push({proposal, found, signal});
      return Object.hasOwn(options, "answer") ? options.answer : true;
    },
    allow: options.allow,
    onDecision: entry => told.push(entry),
  });
  const definition = {
    name: "add_item",
    description: "Adds an item. Call it only when the visitor asks.",
    effect: "write",
    ...(options.timeoutMs && {timeoutMs: options.timeoutMs}),
    ...(options.review && {review: options.review}),
    execute: async (args, context) => {
      ran.push({args, context});
      return {ok: true, added: args.id};
    },
  };
  const gated = gate.gate(definition);
  return {
    gate,
    definition,
    gated,
    asked,
    ran,
    told,
    run: (args, context = {requestId: "request-1"}) => gated.execute(args, context),
  };
}

test("a read and an action that cannot be undone pass through, without the check", () => {
  const gate = new ReviewGate({ask: async () => true});
  for (const effect of ["read", "irreversible"]) {
    const execute = async () => ({ok: true});
    const gated = gate.gate({name: "x", effect, timeoutMs: 2000, review: () => ({ok: true}), execute});
    assert.equal(gated.execute, execute, `${effect}: the action's own code is wrapped`);
    assert.equal(gated.timeoutMs, 2000);
    assert.ok(!Object.hasOwn(gated, "review"), "the runtime is given the review function");
  }
});

test("a write is gated, and so is an action that names no effect, which the runtime takes as a write", () => {
  const gate = new ReviewGate({ask: async () => true});
  for (const effect of ["write", undefined]) {
    const execute = async () => ({ok: true});
    const gated = gate.gate({name: "x", ...(effect && {effect}), execute});
    assert.notEqual(gated.execute, execute);
    assert.equal(gated.timeoutMs, ReviewGate.WAIT_MS, "the visitor gets the longest wait the runtime allows");
  }
  assert.equal(gate.gate({name: "x", effect: "write", timeoutMs: 9000, execute: async () => 1}).timeoutMs, 9000);
});

test("wrap() hands the runtime's register the gated definition", () => {
  const registered = [];
  const gate = new ReviewGate({ask: async () => true});
  const register = gate.wrap(definition => {
    registered.push(definition);
    return "registered";
  });
  assert.equal(register({name: "x", effect: "write", review: () => ({ok: true}), execute: async () => 1}), "registered");
  assert.equal(registered.length, 1);
  assert.ok(!Object.hasOwn(registered[0], "review"));
  assert.equal(registered[0].timeoutMs, ReviewGate.WAIT_MS);
});

test("with no card to show, nothing runs", async () => {
  const set = setup({ask: null});
  assert.deepEqual(await set.run({id: "a"}), {ok: false, declined: true, reason: ReviewGate.NO_CARD});
  assert.equal(set.ran.length, 0);
  assert.equal(set.told[0].answer, "no card");
});

test("a yes runs the change once, with a copy of what the card showed", async () => {
  const set = setup({review: args => ({ok: true, item: {id: args.id, name: "Apple"}})});
  const args = {id: "a", tags: ["x"]};
  const context = {requestId: "request-7", signal: undefined};
  assert.deepEqual(await set.run(args, context), {ok: true, added: "a"});
  assert.equal(set.asked.length, 1);
  assert.equal(set.ran.length, 1);
  const {proposal, found} = set.asked[0];
  assert.deepEqual(
    [proposal.action, proposal.effect, proposal.origin, proposal.requestId],
    ["add_item", "write", ORIGIN, "request-7"],
  );
  assert.deepEqual(proposal.arguments, args);
  assert.deepEqual(found.item, {id: "a", name: "Apple"});
  assert.deepEqual(set.ran[0].args, args);
  assert.notEqual(set.ran[0].args, args, "the action got the caller's own object");
  assert.notEqual(set.ran[0].args, proposal.arguments, "the action got the card's own object");
  assert.equal(set.ran[0].context, context);
  assert.deepEqual([set.told[0].action, set.told[0].answer, set.told[0].requestId], ["add_item", "yes", "request-7"]);
});

test("a no runs nothing, and the agent reads that the visitor said no", async () => {
  const set = setup({answer: false});
  assert.deepEqual(await set.run({id: "a"}), {ok: false, declined: true, reason: ReviewGate.DECLINED});
  assert.equal(set.asked.length, 1);
  assert.equal(set.ran.length, 0);
  assert.equal(set.told[0].answer, "no");
});

test("only exactly true is a yes", async () => {
  for (const answer of ["yes", 1, {}, [], "true", null, undefined, 0, ""]) {
    const set = setup({answer});
    const result = await set.run({id: "a"});
    assert.equal(result.declined, true, `the card answered ${JSON.stringify(answer)}`);
    assert.equal(set.ran.length, 0);
  }
});

test("a card that breaks is never a yes", async t => {
  // The gate reports the broken card on the console.
  t.mock.method(console, "error", () => {});
  const broken = [
    () => {
      throw new Error("no panel");
    },
    async () => {
      throw new Error("no panel");
    },
  ];
  for (const ask of broken) {
    const set = setup({ask});
    assert.deepEqual(await set.run({id: "a"}), {ok: false, declined: true, reason: ReviewGate.NO_CARD});
    assert.equal(set.ran.length, 0);
  }
});

test("a change the site refuses opens no card and gives the site's own reason", async () => {
  const refusal = {ok: false, reason: "That item is sold out.", field: "id"};
  const set = setup({review: () => refusal});
  assert.deepEqual(await set.run({id: "a"}), refusal);
  assert.equal(set.asked.length, 0);
  assert.equal(set.ran.length, 0);
  assert.equal(set.told.length, 0);
});

test("a call that would change nothing asks nothing", async () => {
  const set = setup({review: () => ({ok: true, unchanged: true})});
  assert.deepEqual(await set.run({id: "a"}), {ok: true, added: "a"});
  assert.equal(set.asked.length, 0);
  assert.equal(set.ran.length, 1);
});

test("an action with no check of its own still asks first", async () => {
  const set = setup({answer: false});
  await set.run({id: "a"});
  assert.deepEqual(set.asked[0].found, {ok: true});
  assert.equal(set.ran.length, 0);
});

test("a yes runs nothing when the page changed while the card was open", async () => {
  let version = 4;
  const set = setup({
    review: args => ({ok: true, binds: {id: args.id, version}}),
    ask: async () => {
      // Something else changes the list while the visitor reads the card.
      version = 5;
      return true;
    },
  });
  assert.deepEqual(await set.run({id: "a"}), {ok: false, reason: ReviewGate.CHANGED});
  assert.equal(set.ran.length, 0);
  assert.equal(set.told[0].answer, "changed");
});

test("a yes gives the site's reason when the second check refuses", async () => {
  let open = true;
  const set = setup({
    review: () => open ? {ok: true, binds: {id: "a"}} : {ok: false, reason: "That item is sold out."},
    ask: async () => {
      open = false;
      return true;
    },
  });
  assert.deepEqual(await set.run({id: "a"}), {ok: false, reason: "That item is sold out."});
  assert.equal(set.ran.length, 0);
});

test("only what the check names in binds must stay the same", async () => {
  let clock = "Open now";
  const set = setup({
    review: args => ({ok: true, status: clock, binds: {id: args.id}}),
    ask: async () => {
      clock = "Opens in an hour";
      return true;
    },
  });
  assert.deepEqual(await set.run({id: "a"}), {ok: true, added: "a"});
  assert.equal(set.ran.length, 1);
});

test("without binds, everything the check returned must stay the same", async () => {
  let stock = 3;
  const set = setup({
    review: () => ({ok: true, stock}),
    ask: async () => {
      stock = 2;
      return true;
    },
  });
  assert.deepEqual(await set.run({id: "a"}), {ok: false, reason: ReviewGate.CHANGED});
  assert.equal(set.ran.length, 0);
});

test("the card cannot change what runs: the proposal is frozen", async () => {
  const set = setup({
    ask: async proposal => {
      for (const change of [
        () => {
          proposal.arguments.id = "other";
        },
        () => {
          proposal.arguments.tags.push("extra");
        },
        () => {
          proposal.action = "delete_everything";
        },
      ]) {
        assert.throws(change, TypeError);
      }
      return true;
    },
  });
  await set.run({id: "a", tags: ["x"]});
  assert.deepEqual(set.ran[0].args, {id: "a", tags: ["x"]});
});

test("the visitor's own choice not to be asked skips the card, and nothing else does", async t => {
  const chosen = setup({allow: () => true});
  assert.deepEqual(await chosen.run({id: "a"}), {ok: true, added: "a"});
  assert.equal(chosen.asked.length, 0);
  assert.equal(chosen.told[0].answer, "not asked");
  // Only exactly true skips the card, and a setting that breaks does not.
  t.mock.method(console, "error", () => {});
  for (const allow of [() => "yes", () => 1, () => undefined, () => {
    throw new Error("storage is off");
  }]) {
    const set = setup({allow, answer: false});
    assert.equal((await set.run({id: "a"})).declined, true);
    assert.equal(set.asked.length, 1);
    assert.equal(set.ran.length, 0);
  }
});

test("a refused change is refused even when the visitor chose not to be asked", async () => {
  const set = setup({allow: () => true, review: () => ({ok: false, reason: "Not yours to change."})});
  assert.deepEqual(await set.run({id: "a"}), {ok: false, reason: "Not yours to change."});
  assert.equal(set.ran.length, 0);
});

test("when the runtime stops waiting, the card closes and a late yes runs nothing", async () => {
  const runtime = new AbortController();
  let cardClosed = false;
  let answerLate = null;
  const set = setup({
    ask: (proposal, found, signal) => new Promise(resolve => {
      signal.addEventListener("abort", () => {
        cardClosed = true;
      });
      answerLate = resolve;
    }),
  });
  const call = set.run({id: "a"}, {requestId: "request-1", signal: runtime.signal});
  await sleep(10);
  runtime.abort();
  assert.deepEqual(await call, {ok: false, declined: true, reason: ReviewGate.STOPPED});
  assert.equal(cardClosed, true, "the card was not told to close");
  // The visitor presses the confirm button on a card nobody waits for.
  answerLate(true);
  await sleep(10);
  assert.equal(set.ran.length, 0);
  assert.equal(set.told[0].answer, "stopped");
});

test("a call the runtime already stopped shows no card", async () => {
  const runtime = new AbortController();
  runtime.abort();
  const set = setup();
  assert.deepEqual(await set.run({id: "a"}, {signal: runtime.signal}), {ok: false, declined: true, reason: ReviewGate.STOPPED});
  assert.equal(set.asked.length, 0);
  assert.equal(set.ran.length, 0);
});

test("the card closes by itself before the runtime's limit, so the agent reads that nothing changed", async () => {
  let cardClosed = false;
  // The shortest wait the gate allows is one second.
  const set = setup({
    timeoutMs: 1200,
    ask: (proposal, found, signal) => new Promise(() => {
      signal.addEventListener("abort", () => {
        cardClosed = true;
      });
    }),
  });
  const started = Date.now();
  assert.deepEqual(await set.run({id: "a"}), {ok: false, declined: true, reason: ReviewGate.STOPPED});
  const took = Date.now() - started;
  assert.ok(took >= 900 && took < 1200, `the card closed after ${took} ms`);
  assert.equal(cardClosed, true);
  assert.equal(set.ran.length, 0);
});

test("two changes at once show one card at a time, in order", async () => {
  const open = [];
  let most = 0;
  const order = [];
  const set = setup({
    ask: async proposal => {
      open.push(proposal.arguments.id);
      most = Math.max(most, open.length);
      order.push(proposal.arguments.id);
      await sleep(20);
      open.pop();
      return proposal.arguments.id !== "b";
    },
  });
  const results = await Promise.all([set.run({id: "a"}), set.run({id: "b"}), set.run({id: "c"})]);
  assert.equal(most, 1, "two cards were open at once");
  assert.deepEqual(order, ["a", "b", "c"]);
  assert.deepEqual(results.map(result => result.ok), [true, false, true]);
  assert.deepEqual(set.ran.map(entry => entry.args.id), ["a", "c"]);
});

test("a listener that breaks does not stop the change or the answer", async t => {
  t.mock.method(console, "error", () => {});
  const gate = new ReviewGate({
    origin: ORIGIN,
    ask: async () => true,
    onDecision: () => {
      throw new Error("the list is gone");
    },
  });
  const gated = gate.gate({name: "x", effect: "write", execute: async () => ({ok: true})});
  assert.deepEqual(await gated.execute({}, {}), {ok: true});
});

test("the page's shared gate starts with no card, so it fails closed until the page gives it one", async () => {
  assert.ok(ReviewGate.page instanceof ReviewGate);
  assert.equal(ReviewGate.page.ask, null);
  const gated = ReviewGate.page.gate({name: "x", effect: "write", execute: async () => ({ok: true})});
  assert.deepEqual(await gated.execute({}, {}), {ok: false, declined: true, reason: ReviewGate.NO_CARD});
});
