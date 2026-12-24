// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js"></script>
// The mount markup is the aside with id "assistant" in index.html.
// App is the page's own object, imported by the URL index.html loads it from, so this file
// and the page share one copy of the page state. reviewDetails() below uses it.
import { App } from "./app.js";
import { ReviewGate } from "./review-gate.js";
import { PageRecord } from "./page-record.js";
import { DemoModel } from "./demo-model.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each irreversible action, it shows its own
 * confirmation dialog, written for the visitor. Before each change the visitor can undo,
 * it shows a card in the panel and waits for their answer: site-actions.js registers
 * those changes through the page's ReviewGate, and this file gives the gate its card.
 *
 * After each answer, it adds the page's own line under it: what really changed, from the
 * page's PageRecord. No word of that line comes from the model.
 *
 * To a visitor with no key it offers a demo: a fixed script in this page (demo-model.js)
 * stands in for the AI model, in memory, and everything else stays real.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "I can find AI events, hackathons and conferences on this list, show them on the page, and save them to My plan for you. Ask in your own words, or press one of the examples above the chat.";

  /**
   * The example requests shown as buttons above the chat: a short label, and the request
   * it sends. Each request is one of the network's sample_queries, word for word.
   */
  static SAMPLES = [
    {label: "Free this week", request: "What free AI events are on this week?"},
    {label: "Cash-prize hackathons", request: "Which hackathons with cash prizes are open now?"},
    {label: "Where I can demo", request: "Show only the events where I can demo my project."},
    {label: "Save a top pick", request: "Save the next top pick to my plan."},
  ];

  /**
   * The confirmation dialog's words for each irreversible action. Name each button after
   * what it does, so that "Cancel" never has two meanings. With no irreversible action,
   * leave this empty.
   */
  static DIALOGS = {
    clear_saved_events: {
      title: "Remove all saved events?",
      sentence: "The assistant will take every saved event off My plan, with any notes you wrote on the cards. This cannot be undone.",
      confirm: "Remove all",
      decline: "Keep them",
    },
  };

  /**
   * The card's words for each change the visitor can undo. The decline button starts
   * with a plain "no" word, and each confirm button says what it does.
   */
  static CHANGES = {
    show_events: {
      title: "Change what the Events tab shows?",
      sentence: "The assistant wants to set the page's search and filters for you. Nothing is saved, and you can change them back on the page.",
      confirm: "Show them",
      decline: "Not now",
    },
    save_event: {
      title: "Save this event to My plan?",
      sentence: "The assistant wants to save it for you. Saving is a reminder on this page, not a sign-up. You can undo it right after.",
      confirm: "Save it",
      decline: "Not now",
    },
    drop_saved_event: {
      title: "Take this event off My plan?",
      sentence: "The assistant wants to take it off your saved events. You can undo it right after.",
      confirm: "Take it off",
      decline: "Keep it",
    },
    plan_month: {
      title: "Save these events to My plan?",
      sentence: "The assistant wants to fill the month with the page's own picks. You can undo it right after.",
      confirm: "Save them",
      decline: "Not now",
    },
  };

  /**
   * The card's words for a change this file has no words for, such as a new action.
   */
  static OTHER_CHANGE = {
    title: "Let the assistant make this change?",
    sentence: "The assistant wants to change something on this page. The exact call is below.",
    confirm: "Make the change",
    decline: "Not now",
  };

  /**
   * The label of the card's box for the visitor's own choice not to be asked again.
   */
  static REMEMBER = "Don't ask again in this tab for changes I can undo";

  /**
   * Where the visitor's choice not to be asked is kept: this tab only, until it closes.
   */
  static ASK_KEY = "nyc-ai-events-ask-first";

  /**
   * The same choice in memory, for a browser that keeps nothing.
   */
  static askFirst = true;

  /**
   * The page's own words for each filter value, as its chips say them.
   */
  static FILTER_WORDS = {
    kind: {
      see_projects: "See projects",
      meet_founders: "Meet founders",
      both: "Both",
    },
    hackathons: {
      all_hackathons: "All hackathons",
      free_entry: "Free entry",
      cash_prizes: "Cash prizes",
      prizes_100k_plus: "$100K+ prizes",
    },
    present_slot: {
      any_slot: "Any open slot",
      demo: "Demos",
      pitch: "Pitches",
      talk: "Talks",
    },
    only: {
      top_picks_only: "Top picks",
      free_only: "Hide paid",
      online_only: "Online",
      hide_full: "Hide full",
    },
  };

  /**
   * What each action lets the assistant do, in the visitor's words.
   */
  static ABILITIES = {
    find_events: "find events",
    get_event: "read one event in full",
    list_communities: "list the communities",
    read_plan: "read which events you saved",
    show_events: "set the page's search and filters",
    save_event: "save an event",
    drop_saved_event: "take one saved event off",
    plan_month: "plan a month",
    clear_saved_events: "remove all saved events",
  };

  /**
   * How each answer reads in the list of changes.
   */
  static ANSWERS = {
    "yes": "You agreed.",
    "no": "You said no. Nothing changed.",
    "stopped": "No answer in time. Nothing changed.",
    "changed": "The page changed first. Nothing ran.",
    "not asked": "It ran without asking, as you chose.",
    "no card": "The page could not show it. Nothing ran.",
  };

  /**
   * The words of the page's own line under each answer. The page writes the line from its
   * own record of what its functions did and of what the visitor answered.
   */
  static LINE = {
    label: "From the page",
    title: "Written by this page from its own record, not by the AI model.",
    nothing: "Nothing changed.",
    silent: "The AI model gave no answer. You can ask again.",
  };

  /**
   * The demo's words. The demo is for a visitor with no key: a fixed script in this page
   * stands in for the AI model. Both agents, the actions, the card, the dialog and the
   * page's own line stay the real ones. The sentence of the demo's box is in index.html.
   */
  static DEMO = {
    label: "Demo",
    status: "The demo is on: scripted answers, no AI model.",
    greeting: "This is the demo: every answer is scripted. Press an example above the chat. To see why the page writes its own line, press “Save a top pick” and “Save it”, then “Remove all saved” and “Keep them”. The scripted answer will say that everything was removed, as a small real model did in a test. The line “From the page” under it says what really happened.",
    inUse: "In use: the demo's script in this page, no AI model and no key",
    badge: "Demo script, no AI model",
    sample: {label: "Remove all saved", request: "Remove all my saved events."},
  };

  /**
   * What the demo put aside, to put back when the visitor leaves it, or null while the
   * demo is off. It is kept in memory only, so a reload ends the demo.
   */
  static demo = null;

  /**
   * True once the page can tell that an answer is finished, so it adds its own line.
   * See followTurns().
   */
  static ownLine = false;

  /**
   * The answers the visitor gave in this visit, newest first. They stay in memory only.
   */
  static decisions = [];

  /**
   * How many cards have opened, for an id of each card's title.
   */
  static cards = 0;

  /**
   * The message the agents are working on, as the engine keeps it, or null before the
   * first one. See followMessages().
   */
  static message = null;

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    // The gate asks with this page's card. Until this is set, no change can run.
    ReviewGate.page.ask = AssistantMount.askChange;
    ReviewGate.page.allow = AssistantMount.askingIsOff;
    ReviewGate.page.onDecision = AssistantMount.noteDecision;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      // The stylesheet colours the status dot by this state.
      status.dataset.state = needsKey ? "key" : "ready";
      if (!needsKey) {
        AssistantMount.greet();
      }
      AssistantMount.offerKeyHelp(needsKey);
      AssistantMount.offerSamples();
      AssistantMount.followDeveloperView();
      AssistantMount.ownLine = AssistantMount.followTurns();
      if (AssistantMount.ownLine) {
        AssistantMount.followForms(booted.engine);
      }
      AssistantMount.offerDemo(booted.engine, needsKey);
      AssistantMount.followActions(booted.engine);
      AssistantMount.followMessages(booted.engine);
      AssistantMount.offerAskFirst();
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      status.dataset.state = "off";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Show the example requests as buttons above the chat. A button types its request into
   * the chat and sends it, as the visitor would. Each request is one of the network's
   * sample_queries, which a test checks.
   */
  static offerSamples() {
    const box = document.querySelector("#tries");
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!box || !input || !send) {
      return;
    }
    for (const sample of AssistantMount.SAMPLES) {
      box.append(AssistantMount.sampleButton(sample));
    }
    box.hidden = false;
  }

  /**
   * Make the button of one example request.
   *
   * :param sample: The example, with its label and its request.
   * :return: The button.
   */
  static sampleButton(sample) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = sample.label;
    button.title = sample.request;
    button.addEventListener("click", AssistantMount.askSample.bind(null, sample.request));
    return button;
  }

  /**
   * Show a button that opens the AI model settings while the chat still needs a key.
   *
   * :param needsKey: True when the chat needs the visitor's key.
   */
  static offerKeyHelp(needsKey) {
    const button = document.querySelector("#assistant-keyhelp");
    if (!button) {
      return;
    }
    button.hidden = !needsKey;
    button.addEventListener("click", AssistantMount.openSettings);
  }

  /**
   * Open the AI model settings and move to them.
   */
  static openSettings() {
    const section = document.querySelector(".assistant-settings");
    if (!section) {
      return;
    }
    section.open = true;
    section.scrollIntoView({block: "start"});
    const first = section.querySelector("select, input, button");
    if (first) {
      first.focus({preventScroll: true});
    }
  }

  /**
   * Offer the demo to a visitor who has no key, when the page can run it honestly: the
   * engine takes a model object in memory, and the page can tell when an answer is
   * finished, so it adds its own line and the demo's note. Otherwise the button stays
   * hidden.
   *
   * :param engine: The runtime's engine.
   * :param needsKey: True when the chat needs the visitor's key.
   */
  static offerDemo(engine, needsKey) {
    const offer = document.querySelector("#assistant-demo");
    const strip = document.querySelector("#assistant-demostrip");
    const leave = document.querySelector("#assistant-demoleave");
    const app = document.querySelector("#agent-app");
    const ready = needsKey && AssistantMount.ownLine
      && engine.top && "llm" in engine.top && "mockLLM" in engine
      && document.querySelector("#ns-send") && document.querySelector("#ns-newchat");
    if (!offer || !strip || !leave || !app || !ready) {
      return;
    }
    offer.addEventListener("click", AssistantMount.startDemo);
    leave.addEventListener("click", AssistantMount.stopDemo);
    // On the way down to the chat, so this runs before the chat's own code sends.
    app.addEventListener("click", AssistantMount.keepDemoLocal, true);
    app.addEventListener("keydown", AssistantMount.keepDemoLocal, true);
    offer.hidden = false;
  }

  /**
   * Tell whether the agents work on a message, or a card or a dialog waits for the visitor.
   *
   * :return: True while the chat is busy.
   */
  static chatIsBusy() {
    const bar = document.querySelector("#agent-app .ns-inputbar");
    return Boolean(bar && bar.dataset.turnActive === "true")
      || document.querySelector("dialog.assistant-review[open]") !== null;
  }

  /**
   * Start the demo: put the script in the AI provider's place, in memory, and say so in
   * the panel. The visitor's key, the settings and what the browser stored are not read
   * and not changed. The page's actions stay real, so a yes on a card really changes
   * the page.
   */
  static startDemo() {
    const engine = AssistantMount.engine;
    if (AssistantMount.demo !== null || !engine || !engine.top || AssistantMount.chatIsBusy()) {
      return;
    }
    // A new chat: what was asked before the demo is not part of it.
    document.querySelector("#ns-newchat").click();
    const status = document.querySelector("#assistant-status");
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    const inUse = document.querySelector("#ns-in-use");
    const badge = document.querySelector("#agent-app .ns-llmbadge");
    const tries = document.querySelector("#tries");
    const sample = AssistantMount.sampleButton(AssistantMount.DEMO.sample);
    // What the demo puts aside. stopDemo() puts each back.
    AssistantMount.demo = {
      model: new DemoModel({trace: engine.trace}),
      llm: engine.top.llm,
      mock: engine.mockLLM,
      status: status ? [status.textContent, status.dataset.state] : null,
      first: first ? first.textContent : null,
      inUse: inUse ? [inUse.textContent, inUse.title] : null,
      badge: badge ? [badge.className, badge.textContent, badge.title] : null,
      sample: sample,
    };
    engine.top.llm = AssistantMount.demo.model;
    // With this mark the chat asks for no key, and the runtime marks each reply as a mock.
    engine.mockLLM = true;
    if (status) {
      status.textContent = AssistantMount.DEMO.status;
      status.dataset.state = "demo";
    }
    if (first) {
      first.textContent = AssistantMount.DEMO.greeting;
    }
    if (inUse) {
      inUse.textContent = AssistantMount.DEMO.inUse;
      inUse.title = "";
    }
    if (badge) {
      badge.className = "ns-llmbadge mock";
      badge.textContent = AssistantMount.DEMO.badge;
      badge.title = AssistantMount.DEMO.status;
    }
    if (tries) {
      tries.append(sample);
    }
    AssistantMount.showDemo(true);
    // The button the visitor pressed is hidden now, so focus goes to the first example.
    const next = tries ? tries.querySelector("button") : null;
    if (next) {
      next.focus({preventScroll: true});
    }
  }

  /**
   * Leave the demo: put back the engine's own model and what the panel said before. The
   * chat starts new, so no scripted answer is history for a real model.
   */
  static stopDemo() {
    const demo = AssistantMount.demo;
    const engine = AssistantMount.engine;
    if (demo === null || AssistantMount.chatIsBusy()) {
      return;
    }
    engine.top.llm = demo.llm;
    engine.mockLLM = demo.mock;
    AssistantMount.demo = null;
    document.querySelector("#ns-newchat").click();
    const status = document.querySelector("#assistant-status");
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    const inUse = document.querySelector("#ns-in-use");
    const badge = document.querySelector("#agent-app .ns-llmbadge");
    const offer = document.querySelector("#assistant-demo");
    if (status && demo.status) {
      status.textContent = demo.status[0];
      status.dataset.state = demo.status[1];
    }
    if (first && demo.first !== null) {
      first.textContent = demo.first;
    }
    if (inUse && demo.inUse) {
      inUse.textContent = demo.inUse[0];
      inUse.title = demo.inUse[1];
    }
    if (badge && demo.badge) {
      badge.className = demo.badge[0];
      badge.textContent = demo.badge[1];
      badge.title = demo.badge[2];
    }
    demo.sample.remove();
    AssistantMount.showDemo(false);
    offer.focus({preventScroll: true});
  }

  /**
   * Show the panel's parts for the demo, or for the chat with a key.
   *
   * In the demo, the button that leaves it takes the place of the button that starts it.
   * The demo's box takes the place of the note about the AI provider, right under the
   * chat: in the demo nothing goes to a provider, so that note would not be true.
   *
   * :param on: True while the demo is on.
   */
  static showDemo(on) {
    const note = document.querySelector("#agent-app .asstn");
    document.querySelector("#assistant-demo").hidden = on;
    document.querySelector("#assistant-demoleave").hidden = !on;
    document.querySelector("#assistant-demostrip").hidden = !on;
    if (note) {
      note.hidden = on;
    }
  }

  /**
   * While the demo is on, keep the chat from asking a provider anything. With a model
   * named in the settings, the runtime's chat asks the provider for its list of models
   * before it sends a message. The demo sends nothing anywhere. So for the moment of a
   * send, the Model field reads empty, and it gets its value back right after.
   *
   * :param event: A click or a key press on its way to something in the assistant's panel.
   */
  static keepDemoLocal(event) {
    const box = document.querySelector("#ns-model");
    if (AssistantMount.demo === null || !box || !box.value) {
      return;
    }
    if (event.type === "keydown" && event.key !== "Enter") {
      return;
    }
    // In the settings the visitor works on their own setup, and the fields stay as typed.
    if (event.target instanceof Element && event.target.closest(".assistant-settings") !== null) {
      return;
    }
    const name = box.value;
    box.value = "";
    setTimeout(AssistantMount.putBackModelName.bind(null, box, name), 0);
  }

  /**
   * Give the Model field its value back after a send in the demo.
   *
   * :param box: The Model field.
   * :param name: The value it had.
   */
  static putBackModelName(box, name) {
    if (!box.value) {
      box.value = name;
    }
  }

  /**
   * Keep the visitor in the demo while the agents work on a message: leaving waits until
   * the answer is in the chat.
   *
   * :param busy: True while the agents work on a message.
   */
  static lockDemo(busy) {
    const leave = document.querySelector("#assistant-demoleave");
    if (leave) {
      leave.disabled = busy;
    }
  }

  /**
   * Draw the demo's notes under the page's own line, and bring the end of the answer
   * into view. The script gives a note when its answer is wrong on purpose, so the visitor
   * is never left with a false answer that is not marked. Only this function makes an
   * element with the note's class.
   *
   * :param chat: The chat's list of messages.
   */
  static drawDemoNotes(chat) {
    if (AssistantMount.demo === null) {
      return;
    }
    for (const sentence of AssistantMount.demo.model.take()) {
      const note = document.createElement("div");
      note.className = "demo-note";
      // A screen reader says the note when it appears, after the page's line.
      note.setAttribute("role", "status");
      const tag = document.createElement("span");
      tag.className = "demo-tag";
      tag.textContent = AssistantMount.DEMO.label;
      const text = document.createElement("span");
      text.className = "demo-note-text";
      text.textContent = sentence;
      note.append(tag, " ", text);
      chat.append(note);
    }
    chat.scrollTop = chat.scrollHeight;
    // An example button is above the chat. So the panel moves, when it has to, until the
    // end of the answer is in view: the page's line and the demo's note.
    chat.lastElementChild.scrollIntoView({block: "nearest"});
  }

  /**
   * Type one example request into the chat and send it.
   *
   * :param request: The request text.
   */
  static askSample(request) {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    // While the assistant works on a request, the chat's own button sends a follow-up.
    // An example is a new request, so its button does nothing until the chat is free.
    const bar = input ? input.closest(".ns-inputbar") : null;
    if (!input || !send || send.disabled || input.disabled || (bar && bar.dataset.turnActive === "true")) {
      return;
    }
    input.value = request;
    input.dispatchEvent(new Event("input", {bubbles: true}));
    send.click();
  }

  /**
   * Open "The agents at work" when the visitor turns on the runtime's Developer view,
   * which draws its trace there, so the trace is never hidden in a closed section.
   */
  static followDeveloperView() {
    const app = document.querySelector("#agent-app");
    const section = document.querySelector("#assistant-agents");
    if (!app || !section || typeof MutationObserver === "undefined") {
      return;
    }
    const observer = new MutationObserver(AssistantMount.showDeveloperView.bind(null, app, section));
    observer.observe(app, {attributes: true, attributeFilter: ["data-dev"]});
  }

  /**
   * Open the section and bring it into view when the Developer view is on.
   *
   * :param app: The assistant's mount element.
   * :param section: The details element that holds the agents and the trace.
   */
  static showDeveloperView(app, section) {
    if (app.dataset.dev === "true") {
      section.open = true;
      section.scrollIntoView({block: "nearest"});
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // The page's record keeps the refusal, for the page's own line under the answer.
        PageRecord.page.note({
          kind: "refused",
          action: items[0].action,
          effect: items[0].effect,
          arguments: PageRecord.copy(items[0].arguments),
          result: {
            ok: false,
            reason: content.refusal,
          },
        });
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    if (own) {
      AssistantMount.noteDecision({
        action: items[0].action,
        answer: confirmed ? "yes" : "no",
        at: Date.now(),
      });
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Show the visitor one change they can undo, and wait for their answer. The page's
   * ReviewGate calls this before the change runs, after the page's own check.
   *
   * :param proposal: The change: action, origin, effect, arguments and requestId.
   * :param found: What the page's own check found, such as the event's name and time.
   * :param signal: An AbortSignal that fires when the runtime stops waiting.
   * :return: True only when the visitor pressed the card's confirm button.
   */
  static async askChange(proposal, found, signal) {
    const content = AssistantMount.changeContent(proposal, found);
    const show = AssistantMount.showCard.bind(null, content, signal);
    // The runtime shows its own questions one at a time, and stops the message's clock
    // while one is open. This card waits its turn and stops the clock in the same way.
    const engine = AssistantMount.engine;
    const answer = await (engine && typeof engine.askVisitor === "function"
      ? engine.askVisitor(show, AssistantMount.message)
      : show());
    if (answer.yes && answer.remember) {
      AssistantMount.setAskFirst(false);
    }
    AssistantMount.keepFocusInChat();
    return answer.yes;
  }

  /**
   * Work out what the card says for one change: its words from CHANGES, the readable
   * details from the page's own check, and the exact call. This is plain data, so tests
   * can check it.
   *
   * :param proposal: The change, as the gate describes it.
   * :param found: What the page's own check found.
   * :return: The title, sentence, button labels, details, exact call text and the label
   *   of the box for not being asked again.
   */
  static changeContent(proposal, found) {
    let details = {};
    try {
      details = AssistantMount.changeDetails(proposal.action, found || {}) || {};
    } catch (error) {
      // The card then opens the exact call, and the visitor decides.
      console.error("Could not add details to the card", error);
    }
    return {
      ...(AssistantMount.CHANGES[proposal.action] || AssistantMount.OTHER_CHANGE),
      details: details,
      exact: `${proposal.action} on ${proposal.origin} (${proposal.effect})\n${JSON.stringify(proposal.arguments, null, 2)}`,
      remember: AssistantMount.REMEMBER,
    };
  }

  /**
   * Give the readable details of one change from what the page's own check found, so no
   * rule is copied here. A value that is a list shows as a list.
   *
   * :param action: The action name.
   * :param found: What the page's own check returned.
   * :return: Details by label, or {} when the action has none.
   */
  static changeDetails(action, found) {
    if (action === "save_event" && found.event) {
      return AssistantMount.filled({
        "Event": found.event.name,
        "When": found.event.when,
        "Where": found.event.where,
        "Price": found.event.price,
        "At the same time": (found.same_time_as || []).join("; "),
      });
    }
    if (action === "drop_saved_event" && found.event) {
      return AssistantMount.filled({
        "Event": found.event.name,
        "When": found.event.when,
        "Where": found.event.where,
      });
    }
    if (action === "plan_month" && found.events) {
      // Every event the page would save, in the order of the calendar.
      const byDay = Array.from(found.events).sort(AssistantMount.earlierFirst);
      const shown = [];
      for (const event of byDay) {
        shown.push(`${AssistantMount.dayWords(event.date, false)}: ${event.name}`);
      }
      return AssistantMount.filled({
        "Month": found.month_name,
        "Events to save": shown,
        "Rule": String(found.rule || "").replace("the visitor's", "your"),
      });
    }
    if (action === "show_events" && found.will_show) {
      const will = found.will_show;
      const words = AssistantMount.FILTER_WORDS;
      const only = [];
      for (const [key, label] of Object.entries(words.only)) {
        if (will[key] === true) {
          only.push(label);
        }
      }
      const rows = AssistantMount.filled({
        "Search": will.search ? `“${will.search}”` : "",
        "Kind": words.kind[will.kind],
        "Hackathons": words.hackathons[will.hackathons],
        "Present your project": words.present_slot[will.present_slot],
        "Turned on": only.join(", "),
        "Go to": found.go_to_date ? AssistantMount.dayWords(found.go_to_date) : "",
      });
      return Object.keys(rows).length ? rows : {"Filters": "None. The page will show every event."};
    }
    return {};
  }

  /**
   * Keep the details that have something to show.
   *
   * :param details: Details by label.
   * :return: The same details without the empty ones.
   */
  static filled(details) {
    const kept = {};
    for (const [label, value] of Object.entries(details)) {
      if (Array.isArray(value) ? value.length : value !== undefined && value !== null && value !== "") {
        kept[label] = value;
      }
    }
    return kept;
  }

  /**
   * Write a date such as 2027-01-31 with its weekday.
   *
   * :param day: The date as YYYY-MM-DD.
   * :param withYear: False to leave the year out, as in a list for one month.
   * :return: The date in words, or the text as given when it is not a date.
   */
  static dayWords(day, withYear = true) {
    const date = new Date(`${day}T12:00:00Z`);
    return Number.isNaN(date.getTime()) ? String(day) : date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      ...(withYear && {year: "numeric"}),
      timeZone: "UTC",
    });
  }

  /**
   * Order two events by their day, for a list the visitor reads.
   *
   * :param one: An event with a date.
   * :param other: Another event with a date.
   * :return: A negative number when the first event is earlier.
   */
  static earlierFirst(one, other) {
    return String(one.date).localeCompare(String(other.date));
  }

  /**
   * Tell whether the visitor chose not to be asked about changes they can undo.
   *
   * :return: True only when the visitor turned asking off in this tab.
   */
  static askingIsOff() {
    try {
      return sessionStorage.getItem(AssistantMount.ASK_KEY) === "off";
    } catch (error) {
      return AssistantMount.askFirst === false;
    }
  }

  /**
   * Keep the visitor's choice for this tab and show it.
   *
   * :param on: True to be asked before each change, false to stop being asked.
   */
  static setAskFirst(on) {
    AssistantMount.askFirst = on;
    try {
      if (on) {
        sessionStorage.removeItem(AssistantMount.ASK_KEY);
      } else {
        sessionStorage.setItem(AssistantMount.ASK_KEY, "off");
      }
    } catch (error) {
      // The choice then lasts until the page is reloaded.
    }
    AssistantMount.drawAbilities();
  }

  /**
   * Connect the box under "What the assistant can do" to the visitor's choice.
   */
  static offerAskFirst() {
    const box = document.querySelector("#assistant-askfirst");
    if (!box) {
      return;
    }
    box.addEventListener("change", AssistantMount.askFirstChanged.bind(null, box));
    AssistantMount.drawAbilities();
  }

  /**
   * Keep the choice the visitor just made with the box.
   *
   * :param box: The checkbox.
   */
  static askFirstChanged(box) {
    AssistantMount.setAskFirst(box.checked);
  }

  /**
   * Draw the list again whenever the runtime's list of actions changes.
   *
   * :param engine: The runtime's engine.
   */
  static followActions(engine) {
    const before = engine.actions.onChange;
    engine.actions.onChange = function actionsChanged() {
      if (typeof before === "function") {
        before();
      }
      AssistantMount.drawAbilities();
    };
    AssistantMount.drawAbilities();
  }

  /**
   * Remember the message the agents are working on, so the time a card is open counts
   * as the visitor's time and not against the 90 seconds each message gets.
   *
   * The runtime does this for its own questions: engine.askVisitor(ask, composition)
   * stops the message's clock while the question is open. It gives a website action no
   * way to name its message, so this looks at each message the engine starts. It only
   * looks: the engine gets its own options back unchanged. Without it the card still
   * works, and its open time counts against the message.
   *
   * :param engine: The runtime's engine.
   */
  static followMessages(engine) {
    const make = engine._makeCtx;
    if (typeof make !== "function") {
      return;
    }
    engine._makeCtx = function makeContext(options) {
      if (options && options.isTop && options.composition) {
        AssistantMount.message = options.composition;
      }
      return make.call(this, options);
    };
  }

  /**
   * Notice when an answer is finished, so the page can add its own line under it.
   *
   * The runtime's chat marks its input bar with data-turn-active: "true" while the agents
   * work on a message, and "false" again once the answer is in the chat. This only reads
   * that mark. Without it the chat works as before, and the page adds no line.
   *
   * :return: True when the page can tell that an answer is finished.
   */
  static followTurns() {
    const bar = document.querySelector("#agent-app .ns-inputbar");
    if (!bar || !bar.hasAttribute("data-turn-active") || typeof MutationObserver === "undefined") {
      return false;
    }
    const observer = new MutationObserver(AssistantMount.turnMarked.bind(null, bar));
    observer.observe(bar, {attributes: true, attributeFilter: ["data-turn-active"], attributeOldValue: true});
    return true;
  }

  /**
   * Add the page's line each time the chat's mark goes from "true" back to "false".
   *
   * :param bar: The chat's input bar.
   * :param changes: The changes of the mark, oldest first, each with its value before.
   */
  static turnMarked(bar, changes) {
    AssistantMount.lockDemo(bar.getAttribute("data-turn-active") === "true");
    for (let index = 0; index < changes.length; index++) {
      const next = changes[index + 1];
      const after = next ? next.oldValue : bar.getAttribute("data-turn-active");
      if (changes[index].oldValue === "true" && after !== "true") {
        AssistantMount.afterAnswer();
      }
    }
  }

  /**
   * Add the page's own line under the answer that just finished: what the page's record
   * holds since the line before, and whether the model answered at all.
   */
  static afterAnswer() {
    const chat = document.querySelector("#ns-msgs");
    if (!chat) {
      return;
    }
    const content = AssistantMount.lineContent(PageRecord.page.take(), AssistantMount.modelAnswered(chat));
    AssistantMount.drawLine(chat, content);
    AssistantMount.drawDemoNotes(chat);
  }

  /**
   * Tell whether the chat got an answer to the visitor's last message. The runtime adds
   * no bubble for an empty answer, so the visitor's own message is then the last thing in
   * the chat.
   *
   * :param chat: The chat's list of messages.
   * :return: False when the last thing in the chat, apart from the page's own lines and
   *   the demo's notes, is a message of the visitor.
   */
  static modelAnswered(chat) {
    let last = chat.lastElementChild;
    while (last && (last.classList.contains("page-line") || last.classList.contains("demo-note"))) {
      last = last.previousElementSibling;
    }
    return !(last && last.classList.contains("ns-msg") && last.classList.contains("user"));
  }

  /**
   * Add the page's line after a form in the chat ran actions, too. The runtime runs a
   * form's actions outside a message: engine.submitActions(). This only looks at when
   * that call is over. The engine gets its own arguments and result unchanged.
   *
   * :param engine: The runtime's engine.
   */
  static followForms(engine) {
    const submit = engine.submitActions;
    if (typeof submit !== "function") {
      return;
    }
    engine.submitActions = function submitActions(...given) {
      const sent = submit.apply(this, given);
      Promise.resolve(sent).then(AssistantMount.formSent, AssistantMount.formSent);
      return sent;
    };
  }

  /**
   * Wait until the chat has shown what a form did, then add the page's line.
   */
  static formSent() {
    setTimeout(AssistantMount.afterForm, 0);
  }

  /**
   * Add the page's own line after a form, when the page's record holds something. While
   * the agents work on a message, leave it: the line under that answer will say it.
   */
  static afterForm() {
    const chat = document.querySelector("#ns-msgs");
    const bar = document.querySelector("#agent-app .ns-inputbar");
    if (!chat || (bar && bar.dataset.turnActive === "true")) {
      return;
    }
    const entries = PageRecord.page.take();
    if (entries.length) {
      AssistantMount.drawLine(chat, AssistantMount.lineContent(entries, true));
    }
  }

  /**
   * Sort the page's registered actions by what they may do.
   *
   * :return: The visitor's words for the reads, the writes and the irreversible actions.
   */
  static abilities() {
    const groups = {
      read: [],
      write: [],
      irreversible: [],
    };
    const engine = AssistantMount.engine;
    if (!engine || !engine.top) {
      return groups;
    }
    const catalog = engine.actions.catalog({
      base: engine.top.base,
      network: engine.top.network.name,
    });
    for (const action of catalog) {
      const words = AssistantMount.ABILITIES[action.name] || String(action.name).replace(/_/g, " ");
      if (Object.hasOwn(groups, action.effect)) {
        groups[action.effect].push(words);
      }
    }
    return groups;
  }

  /**
   * Say, from the actions the page really registered, what the assistant can do and what
   * happens before each kind of action. It replaces the runtime's own note, which says
   * that changes run right away.
   */
  static drawAbilities() {
    const box = document.querySelector("#assistant-abilities");
    const askBox = document.querySelector("#assistant-askfirst");
    if (!box) {
      return;
    }
    const off = AssistantMount.askingIsOff();
    if (askBox) {
      askBox.checked = !off;
    }
    const groups = AssistantMount.abilities();
    const lines = [
      ["Looks things up.", groups.read, "Nothing changes."],
      ["Changes you can undo.", groups.write, off
        ? "These now run at once, because you turned off asking in this tab."
        : "The page shows you each change first and waits for your answer."],
      ["Cannot be undone.", groups.irreversible, "The browser always asks first, with the full list."],
    ];
    box.textContent = "";
    for (const [lead, list, rule] of lines) {
      if (!list.length) {
        continue;
      }
      const line = document.createElement("p");
      const strong = document.createElement("strong");
      strong.textContent = lead;
      line.append(strong, ` It can ${AssistantMount.listWords(list)}. ${rule}`);
      box.append(line);
    }
    if (AssistantMount.ownLine) {
      const line = document.createElement("p");
      const strong = document.createElement("strong");
      strong.textContent = "After each answer.";
      line.append(strong, ` The page adds its own line, “${AssistantMount.LINE.label}”, with what really changed. The AI model cannot write that line.`);
      box.append(line);
    }
  }

  /**
   * Join words as a sentence lists them: "a, b and c".
   *
   * :param words: The words.
   * :return: The words in one phrase.
   */
  static listWords(words) {
    if (words.length < 2) {
      return words.join("");
    }
    return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  }

  /**
   * Add one answer to the list of changes under "What the assistant can do", and to the
   * page's record, which keeps it in order with what ran.
   *
   * :param entry: The action, the answer, the time and what the page's check found.
   */
  static noteDecision(entry) {
    PageRecord.page.note({
      kind: "answer",
      action: entry.action,
      arguments: entry.arguments,
      answer: entry.answer,
      found: entry.found,
      at: entry.at,
    });
    AssistantMount.decisions.unshift({
      text: AssistantMount.decisionWords(entry),
      at: entry.at,
    });
    AssistantMount.decisions.length = Math.min(AssistantMount.decisions.length, 8);
    const list = document.querySelector("#assistant-log");
    const title = document.querySelector("#assistant-log-title");
    if (!list || !title) {
      return;
    }
    list.textContent = "";
    for (const decision of AssistantMount.decisions) {
      const item = document.createElement("li");
      const time = document.createElement("time");
      const when = new Date(decision.at);
      time.dateTime = when.toISOString();
      time.textContent = when.toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"});
      item.append(time, ` ${decision.text}`);
      list.append(item);
    }
    list.hidden = false;
    title.hidden = false;
  }

  /**
   * Say one answer in a sentence, such as: Save “Demo Night”. You agreed.
   *
   * :param entry: The action, the answer and what the page's check found.
   * :return: The sentence.
   */
  static decisionWords(entry) {
    return `${AssistantMount.changeWords(entry)}. ${AssistantMount.ANSWERS[entry.answer] || ""}`.trim();
  }

  /**
   * Name the change the visitor was asked about, such as: Save “Demo Night”.
   *
   * :param entry: The action and what the page's check found.
   * :return: The change in a few words, with no full stop.
   */
  static changeWords(entry) {
    const found = entry.found || {};
    if (entry.action === "save_event" && found.event) {
      return `Save “${found.event.name}”`;
    }
    if (entry.action === "drop_saved_event" && found.event) {
      return `Take “${found.event.name}” off My plan`;
    }
    if (entry.action === "plan_month" && found.events) {
      return `Save ${AssistantMount.countWords(found.events.length)} in ${found.month_name}`;
    }
    if (entry.action === "show_events") {
      return "Change what the Events tab shows";
    }
    if (entry.action === "clear_saved_events") {
      return "Remove all saved events";
    }
    return String(entry.action).replace(/_/g, " ");
  }

  /**
   * Work out what the page's own line says after one answer. It reads only the page's
   * record: what the page's own functions returned, what the page's check refused and
   * what the visitor answered. It never reads the model's answer. This is plain data, so
   * tests can check it.
   *
   * :param entries: The entries of the page's record since the line before, oldest first.
   * :param answered: False when the model gave no answer to the visitor's message.
   * :return: The label, the title, changed (true when the page changed) and the
   *   sentences: first what changed, then what did not run and why.
   */
  static lineContent(entries, answered = true) {
    const facts = {
      // What changed, in the order it happened.
      changes: [],
      already: [],
      emptyMonths: [],
      no: [],
      stopped: [],
      stale: [],
      hidden: [],
      unasked: [],
      refused: 0,
      failed: 0,
    };
    const told = AssistantMount.secondLooks(entries);
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      if (entry.kind === "answer") {
        AssistantMount.addAnswer(facts, entry);
      } else if (entry.effect === "read") {
        // A read changes nothing, so the line has nothing to say about it.
      } else if (entry.kind === "refused" && !told.has(index)) {
        facts.refused += 1;
      } else if (entry.kind === "ran") {
        AssistantMount.addRun(facts, entry);
      }
    }
    const sentences = [];
    if (!answered) {
      sentences.push(AssistantMount.LINE.silent);
    }
    for (const change of facts.changes) {
      sentences.push(AssistantMount.changeSentence(change));
    }
    // After a change that failed halfway, the page cannot say that nothing changed.
    if (!facts.changes.length && !facts.failed) {
      sentences.push(AssistantMount.LINE.nothing);
    }
    sentences.push(...AssistantMount.noteSentences(facts));
    return {
      label: AssistantMount.LINE.label,
      title: AssistantMount.LINE.title,
      changed: facts.changes.length > 0,
      sentences: sentences,
    };
  }

  /**
   * Find the refusals that a "changed" answer already tells. After a yes, the gate runs
   * the page's check once more. When that second look refuses, the record holds the
   * refusal and then the answer "changed", both for one and the same call.
   *
   * :param entries: The entries of the page's record, oldest first.
   * :return: The positions of those refusals.
   */
  static secondLooks(entries) {
    const told = new Set();
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      if (entry.kind !== "answer" || entry.answer !== "changed") {
        continue;
      }
      const call = JSON.stringify(entry.arguments);
      for (let before = index - 1; before >= 0; before--) {
        const earlier = entries[before];
        if (earlier.kind === "refused" && earlier.action === entry.action && !told.has(before) && JSON.stringify(earlier.arguments) === call) {
          told.add(before);
          break;
        }
      }
    }
    return told;
  }

  /**
   * Add one answer of the visitor to the facts for the page's line. A yes adds nothing:
   * the change it allowed is in the record by itself.
   *
   * :param facts: The facts, as lineContent() collects them.
   * :param entry: The answer, with the action and what the page's check found.
   */
  static addAnswer(facts, entry) {
    const lists = {
      "no": facts.no,
      "stopped": facts.stopped,
      "changed": facts.stale,
      "no card": facts.hidden,
      "not asked": facts.unasked,
    };
    if (Object.hasOwn(lists, entry.answer)) {
      lists[entry.answer].push(AssistantMount.changeWords(entry));
    }
  }

  /**
   * Add one real run of a change to the facts for the page's line, from what the page's
   * own function returned.
   *
   * :param facts: The facts, as lineContent() collects them.
   * :param entry: The run: the action, and its result or its error.
   */
  static addRun(facts, entry) {
    if (Object.hasOwn(entry, "error")) {
      facts.failed += 1;
      return;
    }
    const result = entry.result !== null && typeof entry.result === "object" ? entry.result : {};
    if (result.ok === false) {
      // The page's own function refused, so nothing changed.
      facts.refused += 1;
      return;
    }
    const last = facts.changes[facts.changes.length - 1];
    if (entry.action === "save_event") {
      const name = AssistantMount.named(result.saved && result.saved.name);
      if (result.already_saved) {
        facts.already.push(name);
      } else if (last && last.kind === "saved") {
        last.names.push(name);
      } else {
        facts.changes.push({kind: "saved", names: [name]});
      }
    } else if (entry.action === "drop_saved_event") {
      const name = AssistantMount.named(result.removed);
      if (last && last.kind === "dropped") {
        last.names.push(name);
      } else {
        facts.changes.push({kind: "dropped", names: [name]});
      }
    } else if (entry.action === "plan_month") {
      const count = Array.isArray(result.saved) ? result.saved.length : 0;
      const month = AssistantMount.monthWords(result.month);
      if (count) {
        facts.changes.push({kind: "month", count: count, month: month});
      } else {
        facts.emptyMonths.push(month);
      }
    } else if (entry.action === "clear_saved_events") {
      facts.changes.push({kind: "cleared", count: Number(result.removed) || 0});
    } else if (entry.action === "show_events") {
      // Only the last one says what the tab shows now.
      facts.changes = facts.changes.filter(AssistantMount.notShown);
      facts.changes.push({kind: "shown", count: Number(result.showing) || 0});
    } else {
      facts.changes.push({kind: "other", words: AssistantMount.ABILITIES[entry.action] || String(entry.action).replace(/_/g, " ")});
    }
  }

  /**
   * Tell whether a change is something other than new filters on the Events tab.
   *
   * :param change: One change, as addRun() keeps it.
   * :return: False for new filters.
   */
  static notShown(change) {
    return change.kind !== "shown";
  }

  /**
   * Say one change in a sentence, from the page's own result.
   *
   * :param change: One change, as addRun() keeps it.
   * :return: The sentence.
   */
  static changeSentence(change) {
    if (change.kind === "saved") {
      return change.names.length === 1
        ? `Saved ${change.names[0]} to My plan.`
        : `Saved ${AssistantMount.countWords(change.names.length)} to My plan: ${AssistantMount.listWords(change.names)}.`;
    }
    if (change.kind === "dropped") {
      return change.names.length === 1
        ? `Took ${change.names[0]} off My plan.`
        : `Took ${AssistantMount.countWords(change.names.length)} off My plan: ${AssistantMount.listWords(change.names)}.`;
    }
    if (change.kind === "month") {
      return `Saved ${AssistantMount.countWords(change.count)} in ${change.month} to My plan.`;
    }
    if (change.kind === "cleared") {
      return change.count === 1
        ? "Removed the one saved event from My plan."
        : `Removed all ${change.count} saved events from My plan.`;
    }
    if (change.kind === "shown") {
      return `The Events tab now shows ${AssistantMount.countWords(change.count)}.`;
    }
    return `The page ran: ${change.words}.`;
  }

  /**
   * Say what did not change and why, after the changes.
   *
   * :param facts: The facts, as lineContent() collects them.
   * :return: The sentences, which can be none.
   */
  static noteSentences(facts) {
    const notes = [];
    if (facts.already.length) {
      notes.push(`${AssistantMount.listWords(facts.already)} ${facts.already.length === 1 ? "was" : "were"} already on My plan.`);
    }
    for (const month of facts.emptyMonths) {
      notes.push(`No event was saved for ${month}.`);
    }
    // What happened at the card, for each change that did not get a plain yes.
    const atTheCard = [
      // A change that ran without a card is worth a note only when something changed.
      ["Ran without asking, as you chose", facts.changes.length ? facts.unasked : []],
      ["You said no to", facts.no],
      ["No answer came in time for", facts.stopped],
      ["The page changed first, so this did not run", facts.stale],
      ["The page could not show this, so it did not run", facts.hidden],
    ];
    for (const [lead, list] of atTheCard) {
      if (list.length) {
        notes.push(`${lead}: ${AssistantMount.listWords(Array.from(new Set(list)))}.`);
      }
    }
    if (facts.refused) {
      notes.push(facts.refused === 1
        ? "The page refused one change the assistant asked for."
        : `The page refused ${facts.refused} changes the assistant asked for.`);
    }
    if (facts.failed) {
      notes.push(facts.failed === 1
        ? "One change failed while it ran. Check the page."
        : `${facts.failed} changes failed while they ran. Check the page.`);
    }
    return notes;
  }

  /**
   * Put a name from the page's own data in quotation marks.
   *
   * :param name: The name, such as an event's.
   * :return: The name in quotation marks, or "an event" when the page gave none.
   */
  static named(name) {
    return typeof name === "string" && name ? `“${name}”` : "an event";
  }

  /**
   * Say a number of events: "1 event", "3 events".
   *
   * :param count: The number.
   * :return: The number with the right word.
   */
  static countWords(count) {
    return `${count} ${count === 1 ? "event" : "events"}`;
  }

  /**
   * Write a month such as 2027-02 in words.
   *
   * :param month: The month as YYYY-MM.
   * :return: The month in words, such as February 2027, or the text as given when it is
   *   not a month.
   */
  static monthWords(month) {
    const date = new Date(`${month}-01T12:00:00Z`);
    return Number.isNaN(date.getTime()) ? String(month) : date.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  /**
   * Draw the page's own line at the end of the chat. It is not a chat bubble, and only
   * this function makes an element with its class, so text in a bubble cannot pass for it.
   * "New chat" removes it with the messages.
   *
   * :param chat: The chat's list of messages.
   * :param content: What the line says, from lineContent().
   * :return: The line's element.
   */
  static drawLine(chat, content) {
    const line = document.createElement("div");
    line.className = "page-line";
    // A screen reader says the line when it appears. It has no name of its own, so its
    // own words are what is read.
    line.setAttribute("role", "status");
    line.dataset.changed = String(content.changed);
    const label = document.createElement("span");
    label.className = "page-line-label";
    label.textContent = content.label;
    label.title = content.title;
    const text = document.createElement("span");
    text.className = "page-line-text";
    text.textContent = content.sentences.join(" ");
    line.append(label, " ", text);
    chat.append(line);
    chat.scrollTop = chat.scrollHeight;
    return line;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   declines the call when this returns anything else.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    if (action === "clear_saved_events") {
      // The page's own read-only check: the same one the operation runs first.
      const check = App.page.checkClearPlan(args.expectedVersion);
      if (!check.ok) {
        return {refusal: check.reason};
      }
      // Every one of them: the visitor agrees to the whole list, so the dialog shows it.
      return {
        "Saved events": check.total,
        "With your notes": check.with_notes,
        "Events": Array.from(check.names),
      };
    }
    return {};
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const parts = AssistantMount.buildCard(content);
    const dialog = parts.dialog;
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Build the parts that the dialog and the card share: a question, a plain sentence,
   * the readable details, the exact call under "Technical details", the box for not
   * being asked again when the content has one, and two buttons.
   *
   * :param content: What it says, from dialogContent() or changeContent().
   * :return: The dialog element, its heading and the box, which is null without one.
   */
  static buildCard(content) {
    AssistantMount.cards += 1;
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    const heading = document.createElement("h2");
    heading.id = `assistant-review-title-${AssistantMount.cards}`;
    dialog.setAttribute("aria-labelledby", heading.id);
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        if (Array.isArray(value)) {
          // A list gets the card's full width, under its label.
          term.className = "wide";
          description.className = "wide";
          const items = document.createElement("ul");
          for (const entry of value) {
            const item = document.createElement("li");
            item.textContent = String(entry);
            items.append(item);
          }
          description.append(items);
        } else {
          description.textContent = String(value);
        }
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    let remember = null;
    if (content.remember) {
      const label = document.createElement("label");
      label.className = "chk";
      remember = document.createElement("input");
      remember.type = "checkbox";
      const words = document.createElement("span");
      words.textContent = content.remember;
      label.append(remember, words);
      dialog.append(exact, label);
    } else {
      dialog.append(exact);
    }
    const buttons = document.createElement("div");
    buttons.className = "assistant-answers";
    buttons.append(confirmButton, declineButton);
    dialog.append(buttons);
    return {
      dialog: dialog,
      heading: heading,
      remember: remember,
    };
  }

  /**
   * Show one card in the panel and promise the visitor's answer.
   *
   * :param content: What the card says, from changeContent().
   * :param signal: An AbortSignal that fires when the runtime stops waiting, or undefined.
   * :return: A promise of {yes, remember}: whether the visitor pressed the confirm
   *   button, and whether they ticked the box.
   */
  static showCard(content, signal) {
    return new Promise(AssistantMount.openCard.bind(null, content, signal));
  }

  /**
   * Open the card inside the assistant's panel, where the visitor is reading. It is not
   * a modal dialog: a change they can undo should not cover the page. The page stays
   * usable, and the gate runs nothing if the page changes while the card is open.
   *
   * :param content: What the card says.
   * :param signal: An AbortSignal that fires when the runtime stops waiting, or undefined.
   * :param resolve: Receives {yes, remember}.
   */
  static openCard(content, signal, resolve) {
    if (signal && signal.aborted) {
      resolve({
        yes: false,
        remember: false,
      });
      return;
    }
    const parts = AssistantMount.buildCard(content);
    const dialog = parts.dialog;
    dialog.classList.add("assistant-change");
    const stop = dialog.close.bind(dialog, "stopped");
    dialog.addEventListener("keydown", AssistantMount.cardKey.bind(null, dialog));
    dialog.addEventListener("close", AssistantMount.finishCard.bind(null, parts, signal, stop, resolve));
    if (signal) {
      // The runtime gave up on the call, so nobody waits for an answer any more.
      signal.addEventListener("abort", stop, {once: true});
    }
    const host = document.querySelector("#assistant-ask") || document.body;
    host.append(dialog);
    AssistantMount.showPanel();
    // Where the visitor was working before the card opened.
    const active = document.activeElement;
    dialog.show();
    AssistantMount.waiting(true);
    dialog.scrollIntoView({block: "nearest"});
    // show() puts focus on the title, which Enter cannot activate. A visitor typing in
    // the page's own form keeps focus, and their keystrokes.
    if (active && active !== document.body && !active.closest("#assistant") && typeof active.focus === "function") {
      active.focus({preventScroll: true});
    }
  }

  /**
   * Close the card as a "no" when the visitor presses Escape inside it.
   *
   * :param dialog: The card.
   * :param event: The key event.
   */
  static cardKey(dialog, event) {
    if (event.key === "Escape") {
      event.stopPropagation();
      dialog.close("decline");
    }
  }

  /**
   * Remove the closed card and report the visitor's answer.
   *
   * :param parts: The card's parts, from buildCard().
   * :param signal: The AbortSignal the card listened to, or undefined.
   * :param stop: The listener that openCard() added to the signal.
   * :param resolve: Receives {yes, remember}.
   */
  static finishCard(parts, signal, stop, resolve) {
    if (signal) {
      signal.removeEventListener("abort", stop);
    }
    parts.dialog.remove();
    AssistantMount.waiting(false);
    const yes = parts.dialog.returnValue === "confirm";
    resolve({
      yes: yes,
      remember: yes && parts.remember !== null && parts.remember.checked,
    });
  }

  /**
   * Open the assistant's panel when the visitor closed it, so a card is never hidden.
   */
  static showPanel() {
    const panel = document.querySelector("#assistant");
    const opener = document.querySelector("#asstb");
    if (panel && panel.hidden && opener) {
      opener.click();
    }
  }

  /**
   * Say in the status line that a card waits for the visitor, and put the line back
   * afterwards. Screen readers read the status line when it changes.
   *
   * :param on: True while a card is open.
   */
  static waiting(on) {
    const status = document.querySelector("#assistant-status");
    if (!status) {
      return;
    }
    if (on) {
      AssistantMount.statusBefore = {
        text: status.textContent,
        state: status.dataset.state,
      };
      status.textContent = "The assistant is waiting for your answer below.";
      status.dataset.state = "ask";
    } else if (AssistantMount.statusBefore) {
      status.textContent = AssistantMount.statusBefore.text;
      status.dataset.state = AssistantMount.statusBefore.state;
      AssistantMount.statusBefore = null;
    }
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
