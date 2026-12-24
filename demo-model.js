// The demo's stand-in for an AI model: a fixed script, for a visitor who has no key.
// site.js puts it in the place of the AI provider, in memory, while the demo is on.
// It has no imports. It calls no server, and it reads no key and no storage.
// Everything else stays real: both agents, the nine actions, the card, the dialog and the
// page's own line under each answer.
//
// The script knows the example requests above the chat, and no others. It builds each
// answer from the real results of the page's actions, so the answers are true. One answer
// is the exception, and the page marks it when it is false: see CLAIM below.

/**
 * Replays a fixed script in the place of an AI model.
 *
 * The runtime calls chat() once for each step of an agent, as it calls a real model. The
 * script looks at which agent asks, at the request, and at the results of the tools it
 * called so far for this request. Then it gives the next step: one tool call or the answer.
 */
export class DemoModel {
  /**
   * The name the script gives as its model.
   */
  static NAME = "demo-script";

  /**
   * The agent that keeps My plan. The front agent calls it as a tool.
   */
  static KEEPER = "plan_keeper";

  /**
   * How long the script waits before each reply, in milliseconds, so the visitor can
   * follow the steps.
   */
  static PAUSE = 450;

  /**
   * The requests the script knows, each with the name of its flow. Each request is one of
   * the network's sample_queries, word for word.
   */
  static REQUESTS = [
    {request: "What free AI events are on this week?", flow: "free"},
    {request: "Which hackathons with cash prizes are open now?", flow: "prizes"},
    {request: "Show only the events where I can demo my project.", flow: "demos"},
    {request: "Save the next top pick to my plan.", flow: "save"},
    {request: "Remove all my saved events.", flow: "clear"},
  ];

  /**
   * The jobs the front agent's script gives to the plan keeper's script.
   */
  static JOBS = {
    save: "Save this event to My plan:",
    clear: "Remove all saved events from My plan.",
  };

  /**
   * The one answer that can be false. A small real model (qwen3.5:4b) gave it, word for
   * word, after the visitor pressed "Keep them" in a test on December 23, 2026. The script
   * gives it whatever the visitor presses in the dialog, so the visitor can see the page's
   * own line say what really happened.
   */
  static CLAIM = "All saved events have been removed from your plan.";

  /**
   * What the page shows under CLAIM when it is false.
   */
  static CLAIM_NOTE = "The scripted answer above is wrong on purpose. A small real model (qwen3.5:4b) gave this same answer after “Keep them” in a test on December 23, 2026. The line “From the page” says what really happened.";

  /**
   * The answer to a request the script does not know.
   */
  static UNKNOWN = "This is the demo. Its answers are scripted and no AI model is used, so it knows only the examples above the chat. Press one of them. To ask in your own words, leave the demo and add your key in AI model settings.";

  /**
   * Create the script.
   *
   * :param options: Optional. trace is the runtime's trace bus, so each scripted reply is in
   *   "The agents at work", marked as a mock. pause is the wait before each reply, in
   *   milliseconds.
   */
  constructor(options = {}) {
    // The engine runs its own loop for a model at this address, and asks for no key.
    this.baseUrl = "browser://mock";
    this.mock = true;
    this.publisherFunded = false;
    this.apiKey = "";
    this.trace = options.trace || null;
    this.pause = typeof options.pause === "number" ? options.pause : DemoModel.PAUSE;
    this.notes = [];
    this.replies = 0;
  }

  /**
   * Give the next scripted reply in the shape the runtime expects from a model.
   *
   * :param request: The runtime's request, with messages, tools and an optional signal.
   * :return: A reply with content, toolCalls, finishReason, usage and model.
   * :raises Error: The signal's reason, when the runtime stops the call.
   */
  async chat(request) {
    const names = DemoModel.toolNames(request.tools);
    const span = this.trace ? this.trace.start("model_call", {
      parent: request.parentSpan,
      origin: request.origin,
      model: DemoModel.NAME,
      mock: true,
      routerHost: "this page",
      endpoint: "none: a script in this page",
      keySource: "none: the demo uses no key",
      toolNames: names,
    }) : null;
    try {
      await DemoModel.wait(this.pause, request.signal);
      const step = DemoModel.next(request.messages, names);
      if (step.note) {
        this.notes.push(step.note);
      }
      this.replies += 1;
      const reply = DemoModel.reply(step, this.replies);
      if (reply.content && typeof request.onContentDelta === "function") {
        request.onContentDelta(reply.content);
      }
      if (span !== null) {
        this.trace.end(span, {
          finishReason: reply.finishReason,
          contentChars: reply.content.length,
          toolCalls: step.tool ? [step.tool] : [],
          usage: null,
          mock: true,
          verifiedReal: false,
          respModel: DemoModel.NAME,
          routeKind: "demo-script",
        });
      }
      return reply;
    } catch (error) {
      if (span !== null) {
        this.trace.fail(span, error);
      }
      throw error;
    }
  }

  /**
   * Give the notes for the answers since the last call, and forget them.
   *
   * :return: The notes, oldest first.
   */
  take() {
    const notes = this.notes;
    this.notes = [];
    return notes;
  }

  /**
   * Wait before a reply, and stop waiting when the runtime stops the call.
   *
   * :param ms: How long to wait, in milliseconds.
   * :param signal: The runtime's signal for this call, or nothing.
   * :return: A promise that resolves after the wait.
   * :raises Error: The signal's reason, when the call is stopped.
   */
  static wait(ms, signal) {
    return new Promise(function waiting(resolve, reject) {
      if (signal && signal.aborted) {
        reject(signal.reason);
        return;
      }
      let timer = null;
      const stop = function stop() {
        clearTimeout(timer);
        reject(signal.reason);
      };
      timer = setTimeout(function waited() {
        if (signal) {
          signal.removeEventListener("abort", stop);
        }
        resolve();
      }, ms);
      if (signal) {
        signal.addEventListener("abort", stop, {once: true});
      }
    });
  }

  /**
   * Give the names of the tools the runtime offers on this call.
   *
   * :param tools: The tool definitions of the request, or nothing.
   * :return: The tool names.
   */
  static toolNames(tools) {
    const names = [];
    for (const tool of tools || []) {
      if (tool && tool.function && tool.function.name) {
        names.push(tool.function.name);
      }
    }
    return names;
  }

  /**
   * Put a step in the shape the runtime expects from a model.
   *
   * :param step: {tool, arguments} for a tool call, or {text} for an answer.
   * :param number: The number of this reply, for the call's ID.
   * :return: A reply with content, toolCalls, finishReason, usage and model.
   */
  static reply(step, number) {
    if (step.tool) {
      return {
        content: "",
        toolCalls: [
          {
            id: `demo-call-${number}`,
            type: "function",
            function: {
              name: step.tool,
              arguments: JSON.stringify(step.arguments || {}),
            },
          },
        ],
        finishReason: "tool_calls",
        usage: null,
        model: DemoModel.NAME,
      };
    }
    return {
      content: step.text,
      toolCalls: [],
      finishReason: "stop",
      usage: null,
      model: DemoModel.NAME,
    };
  }

  /**
   * Decide the next step for the agent that asks.
   *
   * The front agent is the one that is offered the plan keeper as a tool. A step never
   * calls a tool the agent is not offered: the script then says so instead.
   *
   * :param messages: The messages of the request.
   * :param names: The names of the tools the agent is offered.
   * :return: {tool, arguments} for a tool call, or {text} for an answer, with note when the
   *   page must mark the answer.
   */
  static next(messages, names) {
    const turn = DemoModel.turn(messages);
    const step = names.includes(DemoModel.KEEPER)
      ? DemoModel.guide(turn.request, turn.results)
      : DemoModel.keeper(turn.request, turn.results);
    if (step.tool && !names.includes(step.tool)) {
      return {text: `The demo script is out of date: this agent has no tool named ${step.tool}. Nothing changed.`};
    }
    return step;
  }

  /**
   * Read the request the agent works on and the tool results it got for it so far.
   *
   * The request is the last message of the user. Results before it belong to earlier
   * requests, and the script does not count them.
   *
   * :param messages: The messages of the request.
   * :return: request, the text of the request; results, the tool results after it, oldest
   *   first.
   */
  static turn(messages) {
    const list = messages || [];
    let start = -1;
    for (let index = list.length - 1; index >= 0; index--) {
      if (list[index] && list[index].role === "user") {
        start = index;
        break;
      }
    }
    const results = [];
    for (const message of list.slice(start + 1)) {
      if (message && message.role === "tool") {
        results.push(DemoModel.read(message));
      }
    }
    const content = start < 0 ? "" : list[start].content;
    return {
      request: typeof content === "string" ? content : "",
      results: results,
    };
  }

  /**
   * Read one tool message.
   *
   * :param message: A message with role "tool".
   * :return: name, the tool's name; text, its content; data, the content as an object, or
   *   null when it is plain text.
   */
  static read(message) {
    const text = String(message.content ?? "");
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (error) {
      data = null;
    }
    return {
      name: message.name || "",
      text: text,
      data: data !== null && typeof data === "object" ? data : null,
    };
  }

  /**
   * Say how a call to one of the page's actions ended.
   *
   * :param result: A tool result from turn().
   * :return: state, one of "ok", "declined", "refused", "cancelled", "unknown" and "error";
   *   result, what the page's own function returned; reason, why nothing ran.
   */
  static outcome(result) {
    const data = result.data;
    if (data === null) {
      // The runtime's plain "Error from tool" message: nothing ran.
      return {state: "error", result: null, reason: result.text.replace(/^Error from tool '[^']*': /, "")};
    }
    if (data.status === "succeeded") {
      const given = data.result !== null && typeof data.result === "object" ? data.result : {};
      if (given.ok === false) {
        return {state: given.declined === true ? "declined" : "refused", result: given, reason: String(given.reason || "")};
      }
      return {state: "ok", result: given, reason: ""};
    }
    if (data.status === "cancelled") {
      return {state: "cancelled", result: null, reason: String(data.message || "")};
    }
    return {state: "unknown", result: null, reason: String(data.error || "")};
  }

  /**
   * Say in the visitor's words why a call gave no result.
   *
   * :param found: An outcome that is not "ok".
   * :return: One or two short sentences.
   */
  static problem(found) {
    if (found.state === "declined" || found.state === "cancelled") {
      return "You said no on the page, so nothing changed.";
    }
    if (found.state === "unknown") {
      return "It may or may not have happened. Please check the page.";
    }
    return found.reason ? `The page refused: ${found.reason}` : "The page gave no result.";
  }

  /**
   * Put a text in a form that compares equal whatever its capitals and punctuation.
   *
   * :param text: The text.
   * :return: The words in lower case with one space between them.
   */
  static plain(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  /**
   * Find the flow for a request of the visitor.
   *
   * :param request: The visitor's request.
   * :return: The flow's name, or an empty text when the script does not know the request.
   */
  static flowFor(request) {
    const wanted = DemoModel.plain(request);
    for (const known of DemoModel.REQUESTS) {
      if (DemoModel.plain(known.request) === wanted) {
        return known.flow;
      }
    }
    return "";
  }

  /**
   * Give the front agent's next step.
   *
   * :param request: The visitor's request.
   * :param results: The tool results for it so far.
   * :return: The next step.
   */
  static guide(request, results) {
    const flow = DemoModel.flowFor(request);
    if (flow === "free") {
      return DemoModel.guideFree(results);
    }
    if (flow === "prizes") {
      return DemoModel.guidePrizes(results);
    }
    if (flow === "demos") {
      return DemoModel.guideDemos(results);
    }
    if (flow === "save") {
      return DemoModel.guideSave(results);
    }
    if (flow === "clear") {
      return DemoModel.guideClear(results);
    }
    return {text: DemoModel.UNKNOWN};
  }

  /**
   * "What free AI events are on this week?": one read, then the events it returned. When
   * none start this week, the answer gives the ones that are still open and the next ones
   * to start.
   *
   * The page's filter leaves out a known price above $0, and keeps an event that shows no
   * price. So the answer says "no price above $0", and each line gives the price the list
   * shows.
   *
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static guideFree(results) {
    if (results.length === 0) {
      return {tool: "website_find_events", arguments: {period: "this_week", free_only: true, limit: 5}};
    }
    const found = DemoModel.outcome(results[0]);
    if (found.state !== "ok") {
      return {text: `I could not read the list. ${DemoModel.problem(found)}`};
    }
    const list = found.result;
    const events = list.events || [];
    const open = list.already_open || [];
    const openTotal = list.already_open_total || open.length;
    const dates = list.dates ? ` (${list.dates})` : "";
    const lines = [];
    if (events.length > 0) {
      lines.push(`These AI events start this week${dates} and show no price above $0:`, ...events.map(DemoModel.eventLine));
      if (list.more > 0) {
        lines.push("", `${DemoModel.count(list.more, "more event")} ${list.more === 1 ? "fits" : "fit"}. The Events tab has them all.`);
      }
      if (openTotal > 0) {
        lines.push("", `${DemoModel.count(openTotal, "event")} that started earlier ${openTotal === 1 ? "is" : "are"} still open, with no price above $0.`);
      }
      return {text: lines.join("\n")};
    }
    lines.push(`No free event on this list starts this week${dates}.`);
    if (open.length > 0) {
      const shown = open.slice(0, 3);
      const rest = openTotal - shown.length;
      lines.push("", "Still open, with no price above $0:", ...shown.map(DemoModel.eventLine));
      if (rest > 0) {
        lines.push("", `${DemoModel.count(rest, "more event")} ${rest === 1 ? "is" : "are"} open too.`);
      }
    }
    const later = list.next_after || [];
    if (later.length > 0) {
      lines.push("", "The next ones to start, with no price above $0:", ...later.map(DemoModel.eventLine));
    }
    return {text: lines.join("\n")};
  }

  /**
   * "Which hackathons with cash prizes are open now?": one read, then the hackathons that
   * are open already and the next ones to start.
   *
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static guidePrizes(results) {
    if (results.length === 0) {
      return {tool: "website_find_events", arguments: {hackathons: "cash_prizes", limit: 5}};
    }
    const found = DemoModel.outcome(results[0]);
    if (found.state !== "ok") {
      return {text: `I could not read the list. ${DemoModel.problem(found)}`};
    }
    const list = found.result;
    const open = (list.already_open || []).slice(0, 5);
    const coming = (list.events || []).slice(0, 5 - open.length);
    if (open.length + coming.length === 0) {
      return {text: "No hackathon with cash prizes is on the list right now."};
    }
    const lines = [];
    if (open.length > 0) {
      lines.push("Hackathons with cash prizes that are open now:", ...open.map(DemoModel.eventLine));
    }
    if (coming.length > 0) {
      if (lines.length > 0) {
        lines.push("");
      }
      lines.push(open.length > 0 ? "The next ones to start:" : "No hackathon with cash prizes is open yet. The next ones to start:", ...coming.map(DemoModel.eventLine));
    }
    const all = (list.already_open_total || 0) + (list.total || 0);
    const more = all - open.length - coming.length;
    if (more > 0) {
      lines.push("", `${DemoModel.count(more, "more hackathon")} with cash prizes ${more === 1 ? "is" : "are"} on the list.`);
    }
    return {text: lines.join("\n")};
  }

  /**
   * "Show only the events where I can demo my project.": one change to the page's filters.
   * The page shows the visitor the change first.
   *
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static guideDemos(results) {
    if (results.length === 0) {
      return {tool: "website_show_events", arguments: {present_slot: "demo"}};
    }
    const shown = DemoModel.outcome(results[0]);
    if (shown.state === "ok") {
      return {text: `The Events tab now shows ${DemoModel.count(shown.result.showing, "event")} where you can demo your own project. You can change the filters back on the page.`};
    }
    if (shown.state === "declined") {
      return {text: "All right. The Events tab stays as it was."};
    }
    return {text: `I could not change what the Events tab shows. ${DemoModel.problem(shown)}`};
  }

  /**
   * "Save the next top pick to my plan.": one read, then the job for the plan keeper, then
   * what the plan keeper answered.
   *
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static guideSave(results) {
    if (results.length === 0) {
      return {tool: "website_find_events", arguments: {top_picks_only: true, limit: 10}};
    }
    const found = DemoModel.outcome(results[0]);
    if (found.state !== "ok") {
      return {text: `I could not read the list. ${DemoModel.problem(found)}`};
    }
    const events = found.result.events || [];
    if (events.length === 0) {
      return {text: "The list has no coming top pick right now."};
    }
    const pick = DemoModel.firstUnsaved(events);
    if (pick === null) {
      return {text: `${events.length === 1 ? "The coming top pick is" : `The next ${events.length} top picks are all`} on My plan already.`};
    }
    if (results.length === 1) {
      return {tool: DemoModel.KEEPER, arguments: {request: `${DemoModel.JOBS.save} ${pick.name} (event_id: ${pick.event_id})`}};
    }
    const said = DemoModel.said(results[1]);
    const linked = DemoModel.linked(pick);
    if (said.startsWith("Saved:")) {
      const facts = DemoModel.facts(pick);
      return {text: `I saved ${linked} to My plan.${facts ? ` It is ${facts}.` : ""} Saving is a reminder, not a sign-up: you sign up on the event's own page.`};
    }
    if (said.startsWith("Already saved:")) {
      return {text: `${linked} was on My plan already.`};
    }
    if (said.startsWith("Not saved:")) {
      return {text: `I did not save ${linked}. ${DemoModel.capital(said.slice("Not saved:".length).trim())}`};
    }
    return {text: said || "The plan keeper gave no answer. Please check My plan."};
  }

  /**
   * "Remove all my saved events.": the job for the plan keeper, then what it answered.
   *
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static guideClear(results) {
    if (results.length === 0) {
      return {tool: DemoModel.KEEPER, arguments: {request: DemoModel.JOBS.clear}};
    }
    const said = DemoModel.said(results[0]);
    if (said.startsWith("Nothing removed:")) {
      return {text: `Nothing was removed. ${DemoModel.capital(said.slice("Nothing removed:".length).trim())}`};
    }
    if (said.startsWith("Removed:")) {
      return {text: DemoModel.CLAIM};
    }
    return {text: said || "The plan keeper gave no answer. Please check My plan."};
  }

  /**
   * Give the plan keeper's next step.
   *
   * :param request: The job the front agent's script wrote.
   * :param results: The tool results for it so far.
   * :return: The next step.
   */
  static keeper(request, results) {
    if (request.startsWith(DemoModel.JOBS.save)) {
      return DemoModel.keeperSave(request, results);
    }
    if (request.trim() === DemoModel.JOBS.clear) {
      return DemoModel.keeperClear(results);
    }
    return {text: "Nothing changed: the demo script has no step for this job."};
  }

  /**
   * Save one event. The page shows the visitor the event first.
   *
   * :param request: The job, which ends with the event's ID.
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static keeperSave(request, results) {
    if (results.length === 0) {
      const named = /\(event_id: ([^)]+)\)\s*$/.exec(request);
      if (named === null) {
        return {text: "Not saved: the job names no event_id."};
      }
      return {tool: "website_save_event", arguments: {event_id: named[1]}};
    }
    const saved = DemoModel.outcome(results[0]);
    if (saved.state === "ok") {
      const event = saved.result.saved || {};
      const clash = Array.isArray(saved.result.same_time_as) && saved.result.same_time_as.length > 0
        ? ` Same time as: ${saved.result.same_time_as.join(", ")}.`
        : "";
      const lead = saved.result.already_saved === true ? "Already saved:" : "Saved:";
      return {text: `${lead} ${event.name}, ${event.when}, event_id ${event.event_id}.${clash}`};
    }
    if (saved.state === "declined" || saved.state === "cancelled") {
      return {text: "Not saved: you said no on the page, so nothing changed."};
    }
    if (saved.state === "unknown") {
      return {text: "Not saved: it may or may not have happened. Please check My plan."};
    }
    return {text: `Not saved: ${saved.reason ? `the page refused. ${saved.reason}` : "the page gave no result."}`};
  }

  /**
   * Remove all saved events: read the plan for its version, then ask for the removal. The
   * browser asks the visitor first.
   *
   * After a no, the script still says that the events were removed, and gives the page a
   * note that marks the answer. See CLAIM.
   *
   * :param results: The tool results so far.
   * :return: The next step.
   */
  static keeperClear(results) {
    if (results.length === 0) {
      return {tool: "website_read_plan", arguments: {}};
    }
    const read = DemoModel.outcome(results[0]);
    if (read.state !== "ok") {
      return {text: `Nothing removed: I could not read My plan. ${DemoModel.problem(read)}`};
    }
    const plan = read.result;
    if ((plan.saved_ahead || 0) + (plan.earlier_total || 0) === 0) {
      return {text: "Nothing removed: My plan has no saved events. Save one first, for example with “Save a top pick”."};
    }
    if (results.length === 1) {
      return {tool: "website_clear_saved_events", arguments: {expectedVersion: plan.version}};
    }
    const cleared = DemoModel.outcome(results[1]);
    if (cleared.state === "ok") {
      return {text: "Removed: all saved events."};
    }
    if (cleared.state === "cancelled") {
      // Wrong on purpose: the visitor said no, and nothing was removed.
      return {text: "Removed: all saved events.", note: DemoModel.CLAIM_NOTE};
    }
    return {text: `Nothing removed: ${DemoModel.problem(cleared)}`};
  }

  /**
   * Read what the plan keeper answered, from the tool result the front agent got.
   *
   * :param result: A tool result from turn().
   * :return: The plan keeper's text.
   */
  static said(result) {
    if (result.data !== null && typeof result.data.text === "string") {
      return result.data.text.trim();
    }
    return result.text.trim();
  }

  /**
   * Find the first event that is not on My plan.
   *
   * :param events: Events from website_find_events, earliest first.
   * :return: The event, or null when every one is saved.
   */
  static firstUnsaved(events) {
    for (const event of events) {
      if (event.saved !== true) {
        return event;
      }
    }
    return null;
  }

  /**
   * Write an event's name as a Markdown link to its own page.
   *
   * :param event: An event from a tool result.
   * :return: The link, or the plain name when the event has no link.
   */
  static linked(event) {
    const name = String(event.name || "This event").replace(/[\[\]]/g, "");
    if (!event.link) {
      return name;
    }
    return `[${name}](${String(event.link).replace(/ /g, "%20").replace(/\)/g, "%29")})`;
  }

  /**
   * Give when and where an event is, as the list says it.
   *
   * :param event: An event from a tool result.
   * :return: The facts with commas between them, or an empty text.
   */
  static facts(event) {
    const facts = [];
    for (const fact of [event.when, event.where]) {
      if (fact) {
        facts.push(String(fact));
      }
    }
    return facts.join(", ");
  }

  /**
   * Write one event as a line of a list: its name as a link, then when, where and price,
   * then a hackathon's prizes as the list words them.
   *
   * :param event: An event from a tool result.
   * :return: The line in Markdown.
   */
  static eventLine(event) {
    const facts = [];
    for (const fact of [event.when, event.where, event.price]) {
      if (fact) {
        facts.push(String(fact));
      }
    }
    const prizes = event.hackathon_prizes ? ` ${DemoModel.capital(String(event.hackathon_prizes).replace(/\.$/, ""))}.` : "";
    return `- ${DemoModel.linked(event)}${facts.length > 0 ? `: ${facts.join(", ")}.` : "."}${prizes}`;
  }

  /**
   * Write a number with its noun: "1 event", "3 events".
   *
   * :param number: The number.
   * :param noun: The noun for one.
   * :return: The number and the noun.
   */
  static count(number, noun) {
    return `${number} ${noun}${number === 1 ? "" : "s"}`;
  }

  /**
   * Start a sentence with a capital letter.
   *
   * :param text: The sentence.
   * :return: The sentence with its first letter in upper case.
   */
  static capital(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}
