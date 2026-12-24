# New York AI Events

AI events, hackathons and conferences in New York City and online, as flash cards along a
road, and on a cartoon 3D map of the city that a red pickup drives through. An assistant
on the page finds events, shows them and saves them to your plan. It cannot change
anything until you say yes on the page. After each answer, the page adds a line of its
own with what really changed.

This is an entry for the Open Agentic Web Challenge. It follows the Open Agentic Web MVP
Profile 0.3 and runs on the browser runtime of the organizers' starter kit.

Live site: https://nyc-ai-events.vercel.app/

No key at hand? Open the live site, press **Ask**, then **Try the demo, no key needed**.
Scripted answers go through the real cards and the page's own line. No AI model is used,
and the page says so.

## What you can do on the page

- Read the coming AI events and conferences (118 on December 23, 2026) and 66
  communities. Each one links to its host's own page. The list is checked once a week,
  and the page shows the day of the last check.
- Filter by what you want from an event: see projects, meet founders, or both. Find
  hackathons by free entry or prize money. Find events where you can demo, pitch or talk.
- Open **Map** and watch the red pickup drive through a small 3D New York to the address
  of every event, in date order.
- Save events to **My plan**. The page shows events at the same time, your next free day,
  and can plan a month for you.
- Add your own busy times, a calendar file and your resume. They stay in your browser.

The page works without the assistant and without a key.

## The map

The **Map** tab is a cartoon model of New York City with real depth. Press **Next stop**
or scroll down, and the red pickup drives from Times Square to the address of every
event, in date order, and back again.

- Each stop opens the event's card, with the place, the day, the price and a Save button.
  A stop with several events lets you page through them.
- The map follows the page. Search or filter on the Events tab, or ask the assistant to
  show only some events, and the pickup drives only to those.
- Events that are online, outside the map, or have no address yet are listed at the end
  of the drive. None is left out.
- Drag to turn the map. Zoom with the buttons, or with Ctrl and the mouse wheel. The left
  and right arrow keys go one stop back or on.

This site's own code draws the city with WebGL. It uses no map service, no map tiles and
no 3D library, so the page sends nothing to a map company. The shores, roads and places
were set by hand near their real spots. The map is a drawing, not a survey: a pin can
stand a block away from the real door. A browser that cannot draw 3D gets a flat map with
the same drive. With "reduce motion" on, the pickup is at each stop at once.

## What you can ask

Open **Ask** and write in your own words. For example:

- What free AI events are on this week?
- Which hackathons with cash prizes are open now?
- Show only the events where I can demo my project.
- Save the next top pick to my plan.
- Remove all my saved events.

The assistant needs an AI model. Connect one in **AI model settings**: sign in with Otari
or OpenRouter, or paste a key from one of the listed providers. The key stays in your
browser and goes only to the provider you chose. With no key, the demo shows how it
works.

## Try it without a key

Open **Ask** and press **Try the demo, no key needed**. A script in the page then stands
in for the AI model. While the demo is on, the panel says so in its status line, in the
chat and in a box under the chat.

- **The answers are scripted.** Five example buttons work: free events this week,
  hackathons with cash prizes, events where you can demo, save a top pick, and remove all
  saved. Ask anything else and the demo says that it knows only its examples.
- **Everything else is real.** The script takes the model's place in the runtime's own
  loop, for both agents. Its tool calls run the page's real actions on the real list. The
  cards are the real cards, and a yes really changes My plan or the filters. The line
  "From the page" is the page's own, as with a real model.
- **One answer is wrong on purpose.** Press "Save a top pick" and "Save it", then "Remove
  all saved" and "Keep them". The script answers "All saved events have been removed from
  your plan." A small real model gave this answer, word for word, in a test (see the
  table below). The page's own line under it says "Nothing changed. You said no to: Remove
  all saved events." The demo marks its false answer with a note, so no false answer
  stays on the page without a mark.
- **Nothing goes to an AI provider.** The demo needs no key and never reads one. Starting
  and leaving it changes nothing in your settings or in what your browser stored. Only
  what you agree to on a card changes, as always.
- **You can leave at any time.** Press **Leave the demo** under the status line. The chat
  starts new, so no scripted answer becomes history for a real model. The page offers the
  demo only while no key is set.

## The page asks first

The standard says the browser must show the visitor a change before it runs (section 3.1).
The reference runtime asks only before an action marked `irreversible`. An action marked
`write` runs at once. The starter kit's own guide names this gap.

This site closes the gap with one small file, [review-gate.js](review-gate.js), and
changes no runtime file.

```
your request
   ├─ events_guide   reads the list, may set the page's filters
   │    └─ plan_keeper   the only agent that can change My plan
   │         └─ website action
   │              1. the page's own check      refused? the agent gets the reason. No card.
   │              2. a card on the page        what, which event, the exact call
   │              3. your click                only the yes button counts. Escape means no.
   │              4. the check runs again      page changed meanwhile? Nothing runs.
   │              5. the change                with the same values you saw
   └─ the model's answer
        └─ "From the page"   the page's own line: what really changed
```

- **Every change shows a card first.** The card names the event, the day, the place and
  the price from the page's own check, and the exact call under "Technical details".
- **A no is final for that call.** The agent reads that you said no. If it tries again,
  you get a new card. A yes never carries over.
- **Only you can turn the question off.** The card has a box, "Don't ask again in this tab
  for changes I can undo". It lasts until you close the tab. No agent and no page text
  can tick it.
- **The step that cannot be undone always asks.** "Remove all saved events" opens a
  question that blocks the page, with the full list, whatever you chose above.
- **Your own things are out of reach.** Your notes, resume, calendar, busy times and your
  own card are not events. The assistant has no tool for them and never reads them.
- **You can see what happened.** "What the assistant can do" in the panel lists every
  action by what it may do, and every answer you gave in this visit.

## The page tells you what changed

A model can answer "All saved events have been removed" when nothing was removed. The
words of an answer are the model's, and no page can make them true. So after each answer
this page adds one line of its own, with the tag **From the page**.

| You ask | The model answers | The page's own line |
|---|---|---|
| "Remove all my saved events.", and then you press "Keep them" | All saved events have been removed from your plan. | Nothing changed. You said no to: Remove all saved events. |
| "Save the next top pick to my plan.", and then you press "Save it" | The event Context Engineering Guild NYC has been saved to your plan: (and its details) | Saved “Context Engineering Guild NYC” to My plan. |
| "Take it off again.", and you agree | Nothing at all | The AI model gave no answer. You can ask again. Took “Context Engineering Guild NYC” off My plan. |

The first two rows are from one real run on December 23, 2026: a small model
(qwen3.5:4b) on the same computer as a copy of this page. The first row is word for
word. When the model was asked to remove everything, My plan held three events. Its
answer was false: all three were still there, and the page's line said so. The third row
is a page check, where a scripted model gives an empty answer.

- **The page writes it, not the model.** A second small file,
  [page-record.js](page-record.js), sits inside the gate, around each action's own code.
  It keeps what ran and what the page's own function returned. The line is made from
  that record and from your own answers on the cards. No word of the model's answer goes
  into it.
- **The model cannot fake it.** The line is its own element under the answer, outside
  every chat bubble. A model can type the same words into its answer, but they stay
  plain text in its bubble: the runtime gives a model's text no classes and no styles, so
  it cannot make the blue tag.
- **It says what did not happen, too.** A no, a card that was out of date, a call the
  page refused and a change that ran without asking (because you chose that) each get a
  sentence. When no action changed anything, the line says "Nothing changed."
- **It covers changes to the page, not facts.** The line is about My plan and the
  filters. It does not check a date or a price in the model's answer. For those, each
  event links to its host's own page.

## What an attacker can try

The text of an event is written by its host, and the assistant reads it. So the page
treats the model as something that can be talked into anything.

| What could go wrong | What stops it | Where it is checked |
|---|---|---|
| An event's text tells the model to save or remove your events | The agent that reads events in full has no tool that changes My plan. The other agent's changes each need your click. | Page check "a model that obeys an attacker changes nothing without the visitor's click" |
| The model asks again and again after a no | Each try opens a new card. Only your own tick box stops the question. | Page checks "each change shows a card first with the real values, and a no changes nothing" and "only the visitor can turn off the question, and never for what cannot be undone" |
| The page changes while a card is open | The page checks again after your click. If it is not what you agreed to, nothing runs. | Page check "a yes to a card that is out of date runs nothing", gate tests |
| The model says it made a change that it did not make, or says nothing after making one | After each answer the page adds its own line, from its own record of what ran. The model's words are not used for it, and the model's text cannot take its look. | Page checks "after a no, the page's own line says that nothing changed, whatever the model's answer claims" and "after a yes, the page's own line names what was saved, also when the model gives no answer" |
| The model reaches for your notes, resume or calendar | No tool returns them. Your own card and busy times are refused by the page's own check. | Page check "the assistant cannot touch the visitor's own card or the times they blocked" |
| The model's answer tries to load a script or a picture from another site | The page's content policy runs only this site's scripts and loads only this site's images. | The policy in [index.html](index.html) |
| Another site shows this page in a hidden frame to borrow your click | The host is told that only this site may frame its pages. | [tests/hosting.test.mjs](tests/hosting.test.mjs) |
| Your key leaks | It is kept in your browser and sent only to the model provider you chose. | The organizers' check, line P6 |
| Another agent site calls this one | Nothing is shared with other sites today. When the owner opens it, a caller gets the three public reads and never a change. | Page check "the bridge shares only the three public reads" |

## Check it yourself

Everything below needs Node 22 or newer and no packages. The page checks also need
Chrome. Nothing needs a key, and nothing is sent anywhere: a scripted model stands in for
the AI provider.

```
npm start        serve the site at http://127.0.0.1:8080/
npm test         run every check below
```

| Check | What it covers | Count |
|---|---|---|
| `node tests/run-page-checks.mjs` | The real page, the real runtime, both agents, the chat, the demo and the map in Chrome | 35 |
| `node --test tests/review-gate.test.mjs` | The gate alone: yes, no, stale, stopped, timed out, broken card | 24 |
| `node --test tests/page-record.test.mjs` | The record alone: what ran, what the page refused, and the order with the gate | 20 |
| `node --test tests/demo-model.test.mjs` | The demo's script alone: each example step by step, the one wrong answer and its note, and that the script asks nothing outside the page | 21 |
| `node --test tests/events-core.test.mjs` | The search, the dates and the filters | 15 |
| `node --test tests/hosting.test.mjs` | The headers and the local server | 10 |
| `node --test tests/city-model.test.mjs` | The map: where an address lands, the roads, the route, and that no event is lost | 12 |
| `node --test tests/runtime.test.mjs` | The runtime copy is the starter kit's, byte for byte | 3 |

The page checks also run in any browser: open
[/tests/ on the live site](https://nyc-ai-events.vercel.app/tests/) and watch them. From
a command line, `node tests/run-page-checks.mjs --url https://nyc-ai-events.vercel.app/`
runs them against the live site. All of them pass there. Four of them run the demo: they
watch every request the page makes with `fetch` and fail when one goes to another site.
In a browser that holds a key for this site, the page offers no demo, and those four
only leave a note.

On the live address, the organizers' conformance check (version 1.0.0) gives **Result:
PASS**: 26 lines PASS, none FAIL and none WARN (December 24, 2026). Two lines read INFO,
and here is why:

- **P2** needs the checker's own model key. Without one it skips the request to a real
  model.
- **P4** asks whether the page asks before the irreversible action. The checker first
  tries to save events. This page shows a card each time, the checker answers no, and so
  My plan is empty when it then asks to remove everything. The page refuses that call
  with a reason and opens no question, because there is nothing to remove. The checker
  reports that it saw nothing either way. Page check "the irreversible action asks first,
  and a no changes nothing" covers the case with saved events.

## Use the gate in your own site

[review-gate.js](review-gate.js) has no imports. Any site built on the starter kit's
runtime can copy it.

```js
import { ReviewGate } from "./review-gate.js";

// Your card: show the change, resolve to true only when the visitor says yes.
const gate = new ReviewGate({ask: showCard});   // showCard(proposal, found, signal)

export function registerActions(actions) {
  const register = gate.wrap(actions.register);
  register({
    name: "add_item",
    effect: "write",
    review: checkAdd,     // looks only: {ok: false, reason} or {ok: true, ...details, binds}
    execute: addItem,     // runs only after a yes, with a copy of the arguments on the card
    // name, description and inputSchema as usual
  });
}
```

Reads and irreversible actions pass through unchanged. With no card function the gate
fails closed: no write runs.

[page-record.js](page-record.js) has no imports either. Put it inside the gate, and after
each answer write your own line from what it kept:

```js
import { PageRecord } from "./page-record.js";

const record = new PageRecord();
const gate = new ReviewGate({ask: showCard, onDecision: answer => record.note({kind: "answer", ...answer})});

const gated = gate.wrap(actions.register);
const register = definition => gated(record.watch(definition));

// When the model's answer is on the page:
const entries = record.take();   // {kind: "ran" | "refused" | "answer", action, result, ...} in order
```

A no leaves an answer in the record and no run, because the record wraps the action's own
code and that code never started.

## How it is built

| File | What it holds |
|---|---|
| [index.html](index.html), [app.js](app.js), [app.css](app.css) | The page itself |
| [events-data.js](events-data.js) | The event list. [tools/sync-data.mjs](tools/sync-data.mjs) writes it. |
| [events-core.js](events-core.js) | Search, dates and filters. No page, storage or network, so the bridge and the tests share it. |
| [city-data.js](city-data.js) | The map's hand-made geography: shores, roads and places |
| [city-model.js](city-model.js) | Where an address is on the map, and the route from stop to stop. No page, so the tests run it. |
| [city-mesh.js](city-mesh.js), [city-gl.js](city-gl.js) | The 3D city as triangles, and the WebGL code that paints it |
| [city-tour.js](city-tour.js), [city.css](city.css) | The Map tab: the drive, the pins and the cards |
| [nyc_ai_events.hocon](nyc_ai_events.hocon) | The two agents. The kit's build tool turns it into `nyc_ai_events.network.json`. |
| [agent-manifest.json](agent-manifest.json) | What the site publishes to other agents and tools |
| [action-defs.js](action-defs.js), [site-actions.js](site-actions.js) | The nine actions the agents can call |
| [review-gate.js](review-gate.js) | Shows each change to the visitor before it runs |
| [page-record.js](page-record.js) | Keeps what each action really did, for the page's own line under an answer |
| [site.js](site.js), [assistant.css](assistant.css) | The Ask panel, the card, the dialog, the page's own line and the demo's start and end |
| [demo-model.js](demo-model.js) | The demo's script: the answers and tool calls for five example requests. No imports, no network, no storage. |
| [bridge/](bridge/) | The three public reads other agent sites may call |
| [runtime/](runtime/) | The starter kit's browser runtime, unchanged. [tests/runtime-lock.json](tests/runtime-lock.json) pins each file to the kit's commit. |
| [tools/hosting.mjs](tools/hosting.mjs) | The headers a host must send. It writes `_headers` and `vercel.json`. |
| [tools/serve.mjs](tools/serve.mjs) | A local server that sends the same headers |

The nine actions:

| Action | What it may do | Who holds it |
|---|---|---|
| `find_events`, `get_event`, `list_communities` | Read the public list | `events_guide` (`find_events` also `plan_keeper`) |
| `read_plan` | Read which events are saved | `plan_keeper` |
| `show_events` | Set the page's search and filters. Asks first. | `events_guide` |
| `save_event`, `drop_saved_event`, `plan_month` | Change My plan. Each asks first. | `plan_keeper` |
| `clear_saved_events` | Remove all saved events. Cannot be undone. Always asks. | `plan_keeper` |

## Honest notes

- The demo is a script, not an AI model. It knows five example requests and nothing
  else, and one of its answers is wrong on purpose and marked. To ask in your own words,
  you need your own model key.
- For the demo, the page puts its script in the engine's model slot in memory
  (`engine.top.llm`) and sets the engine's mock mark (`engine.mockLLM`). The runtime
  documents neither. No runtime file changes. If a later runtime drops them, the page
  offers no demo. With a model named in the settings, the runtime's chat asks the
  provider for its list of models before it sends a message. In the demo, the page
  empties the Model field for that moment and puts the name back, so nothing is asked.
  After the first scripted reply, the chat's badge shows the runtime's own mark for a
  model that is not real ("MOCK LLM").
- The agents are checked with a scripted model, with the organizers' checker and in real
  runs with one small open model (qwen3.5:4b on the owner's own computer, December 23,
  2026). A small model can still give a wrong answer, as the table above shows. Larger
  models through a router are not measured here yet.
- Both agents read short event texts, and `events_guide` can ask `plan_keeper` to change
  My plan. The split makes an attack harder. The card is what stops it.
- So that a card's waiting time counts as your time and not the assistant's, the page
  reads one private part of the runtime (`engine._makeCtx`). It only looks. If a later
  runtime drops it, the card still works and only the clock changes.
- The runtime has no event for "the answer is finished". For its own line, the page
  watches the mark the runtime puts on the chat's input bar (`data-turn-active`), and for
  a chat form it wraps `engine.submitActions` in memory. No runtime file changes. If a
  later runtime drops the mark, the page adds no line, and the panel does not promise
  one.
- The page's own line is about what the page did. It cannot tell you whether the rest of
  an answer is right.
- The other agent sites cannot call this site yet. The three public reads are ready, and
  the list of allowed callers is empty until the owner opens it.
- The map is a drawing. The buildings are made up, and when a host gives only an area,
  the card at that stop says that the pin shows the area.
- The typeface comes from Google Fonts, so a visit is seen by Google.

## Hosting

Any static host works. The host must send a few headers, listed in
[tools/hosting.mjs](tools/hosting.mjs). `_headers` (Netlify, Cloudflare Pages) and
`vercel.json` (Vercel) are made from that one list, and a test fails when they drift.

The live site runs on Vercel. Vercel also sends `Access-Control-Allow-Origin: *` with
every static file. Every file is public and the site keeps no visitor data on a server,
so other sites can read nothing they could not already read.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
