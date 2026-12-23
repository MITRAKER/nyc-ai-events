# New York AI Events

AI events, hackathons and conferences in New York City and online, as flash cards along a
road, and on a cartoon 3D map of the city that a red pickup drives through. An assistant
on the page finds events, shows them and saves them to your plan. It cannot change
anything until you say yes on the page.

This is an entry for the Open Agentic Web Challenge. It follows the Open Agentic Web MVP
Profile 0.3 and runs on the browser runtime of the organizers' starter kit.

Live site: https://nyc-ai-events.vercel.app/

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
browser and goes only to the provider you chose.

## The page asks first

The standard says the browser must show the visitor a change before it runs (section 3.1).
The reference runtime asks only before an action marked `irreversible`. An action marked
`write` runs at once. The starter kit's own guide names this gap.

This site closes the gap with one small file, [review-gate.js](review-gate.js), and
changes no runtime file.

```
your request
   └─ events_guide   reads the list, may set the page's filters
        └─ plan_keeper   the only agent that can change My plan
             └─ website action
                  1. the page's own check      refused? the agent gets the reason. No card.
                  2. a card on the page        what, which event, the exact call
                  3. your click                only the yes button counts. Escape means no.
                  4. the check runs again      page changed meanwhile? Nothing runs.
                  5. the change                with the same values you saw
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

## What an attacker can try

The text of an event is written by its host, and the assistant reads it. So the page
treats the model as something that can be talked into anything.

| What could go wrong | What stops it | Where it is checked |
|---|---|---|
| An event's text tells the model to save or remove your events | The agent that reads events in full has no tool that changes My plan. The other agent's changes each need your click. | Page check "a model that obeys an attacker changes nothing without the visitor's click" |
| The model asks again and again after a no | Each try opens a new card. Only your own tick box stops the question. | Page checks "each change shows a card first with the real values, and a no changes nothing" and "only the visitor can turn off the question, and never for what cannot be undone" |
| The page changes while a card is open | The page checks again after your click. If it is not what you agreed to, nothing runs. | Page check "a yes to a card that is out of date runs nothing", gate tests |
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
| `node tests/run-page-checks.mjs` | The real page, the real runtime, both agents and the map in Chrome | 28 |
| `node --test tests/review-gate.test.mjs` | The gate alone: yes, no, stale, stopped, timed out, broken card | 24 |
| `node --test tests/events-core.test.mjs` | The search, the dates and the filters | 15 |
| `node --test tests/hosting.test.mjs` | The headers and the local server | 10 |
| `node --test tests/city-model.test.mjs` | The map: where an address lands, the roads, the route, and that no event is lost | 12 |
| `node --test tests/runtime.test.mjs` | The runtime copy is the starter kit's, byte for byte | 3 |

The page checks also run in any browser: open
[/tests/ on the live site](https://nyc-ai-events.vercel.app/tests/) and watch them. From
a command line, `node tests/run-page-checks.mjs --url https://nyc-ai-events.vercel.app/`
runs them against the live site. All of them pass there.

On the live address, the organizers' conformance check (version 1.0.0) gives **Result:
PASS**: 26 lines PASS, none FAIL and none WARN (December 23, 2026). Two lines read INFO,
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
| [site.js](site.js), [assistant.css](assistant.css) | The Ask panel, the card and the dialog |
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

- The assistant needs your own model key today. There is no free demo mode yet.
- The agents are checked with a scripted model and with the organizers' checker. A full
  run with a real model is still to come.
- Both agents read short event texts, and `events_guide` can ask `plan_keeper` to change
  My plan. The split makes an attack harder. The card is what stops it.
- So that a card's waiting time counts as your time and not the assistant's, the page
  reads one private part of the runtime (`engine._makeCtx`). It only looks. If a later
  runtime drops it, the card still works and only the clock changes.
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
