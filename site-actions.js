// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Every action here wraps a method of the page's own object, App.page, so the assistant and
// the page's buttons share one set of rules. No rule is copied into this file.
// The methods return {ok: false, reason, field} when they refuse, before they change
// anything, and throw only on an unexpected failure, which the runtime reports as "unknown".
// app.js is imported by the same URL the page loads it from, so there is one page state.
import { App } from "./app.js";
import { ReadDefs } from "./action-defs.js";
import { ReviewGate } from "./review-gate.js";
import { PageRecord } from "./page-record.js";

/**
 * Describes the site's operations as actions the agents can call.
 *
 * A read runs at once. A write here is something the visitor can undo on the page. The
 * runtime would run it at once too, so each write goes through the page's ReviewGate: the
 * page's own check looks first, the visitor sees the change on a card, and it runs only
 * after they agree. The one action that cannot be undone is marked "irreversible", so the
 * runtime itself asks the visitor before it runs.
 *
 * The page's PageRecord watches each action's own code. After each answer, the page says
 * from that record what really changed, whatever the model wrote.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    // The gate leaves reads and the irreversible action as they are.
    const gated = ReviewGate.page.wrap(actions.register);
    const register = SiteActions.watched.bind(null, gated);
    register(SiteActions.findEventsAction());
    register(SiteActions.getEventAction());
    register(SiteActions.listCommunitiesAction());
    register(SiteActions.showEventsAction());
    register(SiteActions.readPlanAction());
    register(SiteActions.saveEventAction());
    register(SiteActions.dropSavedEventAction());
    register(SiteActions.planMonthAction());
    register(SiteActions.clearSavedEventsAction());
  }

  /**
   * Register one action with the page's record watching it. The record wraps the action's
   * own code, inside the gate. So a change the visitor said no to is not in the record,
   * because it never ran.
   *
   * :param gated: The gate's register function.
   * :param definition: The action definition.
   * :return: What the runtime's register returns.
   */
  static watched(gated, definition) {
    return gated(PageRecord.page.watch(definition));
  }

  /**
   * Describe the read that finds events on the list.
   *
   * :return: The action definition.
   */
  static findEventsAction() {
    return {...ReadDefs.findEvents(true), execute: SiteActions.findEvents};
  }

  /**
   * Find events with the page's own filter rules.
   *
   * :param args: The validated filters.
   * :return: Today's date and the matching events, or {ok: false, reason} for a bad date span.
   */
  static findEvents(args) {
    return App.page.findEvents(args);
  }

  /**
   * Describe the read of one event.
   *
   * :return: The action definition.
   */
  static getEventAction() {
    return {...ReadDefs.getEvent(true), execute: SiteActions.getEvent};
  }

  /**
   * Read one event in full.
   *
   * :param args: The validated arguments with event_id.
   * :return: The event, or {ok: false, reason} when the list has no such event.
   */
  static getEvent(args) {
    return App.page.getEvent(args.event_id);
  }

  /**
   * Describe the read of the communities that run the events.
   *
   * :return: The action definition.
   */
  static listCommunitiesAction() {
    return {...ReadDefs.listCommunities(), execute: SiteActions.listCommunities};
  }

  /**
   * List the communities.
   *
   * :param args: The validated arguments, with optional text.
   * :return: The communities with and without events now.
   */
  static listCommunities(args) {
    return App.page.listCommunities(args.text);
  }

  /**
   * Describe the write that changes what the visitor sees on the Events tab.
   *
   * :return: The action definition.
   */
  static showEventsAction() {
    return {
      name: "show_events",
      description: "Change what the visitor sees: open the Events tab and set the page's filters and search box, as if the visitor pressed them. "
        + "It replaces the filters and the search that were set; a call with no filters shows every event. go_to_date scrolls the list to that day. "
        + "The page shows the visitor the change first; when they say no, it returns ok false with declined true and changes nothing. "
        + "Returns how many events the page now shows. Call it only when the visitor asks to show, filter or see events on the page, not for a question you can answer in the chat. "
        + "It saves nothing, and the visitor can change the filters again on the page.",
      // A write: the gate shows it to the visitor first. They undo it with the page's own chips.
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ...ReadDefs.FILTERS,
          go_to_date: {
            type: "string",
            format: "date",
            description: "Scroll to the first day with events on or after this date, as YYYY-MM-DD.",
          },
        },
      },
      review: SiteActions.reviewShowEvents,
      execute: SiteActions.showEvents,
    };
  }

  /**
   * Look at what show_events would set, with the page's own check.
   *
   * :param args: The validated filters and go_to_date.
   * :return: What the page would show, or {ok: false, reason} when the page refuses.
   */
  static reviewShowEvents(args) {
    return App.page.checkShow(args);
  }

  /**
   * Set the page's filters through the page's own function.
   *
   * :param args: The validated filters and go_to_date.
   * :return: How many events the page shows now, and its filters.
   */
  static showEvents(args) {
    return App.page.showEvents(args);
  }

  /**
   * Describe the read of the visitor's saved events.
   *
   * :return: The action definition.
   */
  static readPlanAction() {
    return {
      name: "read_plan",
      description: "Read the visitor's My plan: today's date, the saved events ahead, each with its step (Saved, Signed up, Went or In touch) and any saved event at the same time, and the plan's version. "
        + "It never returns the visitor's notes. Call it before you answer about the plan, and again in each turn that needs it: the visitor can also change the plan on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readPlan,
    };
  }

  /**
   * Return a fresh copy of the visitor's saved events.
   *
   * :return: The plan as plain JSON data.
   */
  static readPlan() {
    return App.page.readPlan();
  }

  /**
   * Describe the write that saves one event.
   *
   * :return: The action definition.
   */
  static saveEventAction() {
    return {
      name: "save_event",
      description: "Save one event to the visitor's My plan, as the Save button on its card does. Call it only when the visitor asks to save, add or keep an event. "
        + "Takes an event_id from website_find_events in this turn. The page shows the visitor the event first; when they say no, it returns ok false with declined true. "
        + "Returns the saved event, any saved event at the same time, and the new version, or ok false with a reason. "
        + "Saving is only a reminder: it does not sign the visitor up, so give the event's link for that. The visitor can undo it with Undo on the page.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["event_id"],
        properties: {
          event_id: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "The event's event_id, copied exactly from a tool result of this turn.",
          },
        },
      },
      review: SiteActions.reviewSaveEvent,
      execute: SiteActions.saveEvent,
    };
  }

  /**
   * Look at what save_event would save, with the page's own check.
   *
   * :param args: The validated arguments with event_id.
   * :return: The event and any saved event at the same time, or {ok: false, reason}.
   */
  static reviewSaveEvent(args) {
    return App.page.checkSave(args.event_id);
  }

  /**
   * Save an event through the function the card's Save button uses.
   *
   * :param args: The validated arguments with event_id.
   * :return: The saved event and the plan's new version, or {ok: false, reason}.
   */
  static saveEvent(args) {
    return App.page.saveEvent(args.event_id);
  }

  /**
   * Describe the write that takes one saved event off the plan.
   *
   * :return: The action definition.
   */
  static dropSavedEventAction() {
    return {
      name: "drop_saved_event",
      description: "Take one saved event off the visitor's My plan. Call it only when the visitor asks to remove or unsave that event. "
        + "Takes an event_id from website_read_plan in this turn. It works only for a card without the visitor's own steps or notes: the site refuses the others, and the visitor removes those on the My plan tab. "
        + "The page asks the visitor first; when they say no, it returns ok false with declined true. "
        + "Returns the name it removed and the new version, or ok false with a reason. The visitor can undo it with Undo on the page.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["event_id"],
        properties: {
          event_id: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "The saved event's event_id, copied exactly from a tool result of this turn.",
          },
        },
      },
      review: SiteActions.reviewDropSavedEvent,
      execute: SiteActions.dropSavedEvent,
    };
  }

  /**
   * Look at what drop_saved_event would take off, with the page's own check.
   *
   * :param args: The validated arguments with event_id.
   * :return: The saved event, or {ok: false, reason} when the page refuses.
   */
  static reviewDropSavedEvent(args) {
    return App.page.checkTakeOff(args.event_id);
  }

  /**
   * Take a saved event off the plan through the page's own function.
   *
   * :param args: The validated arguments with event_id.
   * :return: The removed event's name and the plan's new version, or {ok: false, reason}.
   */
  static dropSavedEvent(args) {
    return App.page.takeOffPlan(args.event_id);
  }

  /**
   * Describe the write that fills one month of the plan.
   *
   * :return: The action definition.
   */
  static planMonthAction() {
    return {
      name: "plan_month",
      description: "Fill one month of the visitor's My plan, as the page's \"Plan this month for me\" button does. Call it only when the visitor asks to plan a month. "
        + "The site picks the events by its own rule: at most one a day and two a week, only free events that are not full and that fit the visitor's days. "
        + "The page shows the visitor the picked events first; when they say no, it returns ok false with declined true. "
        + "Returns the events it saved, which can be none, and the new version. The visitor can undo it with Undo on the page.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["month"],
        properties: {
          // An enum of the real months stops the model from inventing one.
          month: {
            type: "string",
            enum: App.page.planMonths(),
            description: "The month to fill, as YYYY-MM.",
          },
        },
      },
      review: SiteActions.reviewPlanMonth,
      execute: SiteActions.planMonth,
    };
  }

  /**
   * Look at what plan_month would save, with the page's own rule.
   *
   * :param args: The validated arguments with month.
   * :return: The events the page would save, or {ok: false, reason}.
   */
  static reviewPlanMonth(args) {
    return App.page.checkPlanMonth(args.month);
  }

  /**
   * Fill a month through the function the page's own button uses.
   *
   * :param args: The validated arguments with month.
   * :return: The events saved and the plan's new version, or {ok: false, reason}.
   */
  static planMonth(args) {
    return App.page.planMonth(args.month);
  }

  /**
   * Describe the operation that cannot be undone, which the visitor must confirm.
   *
   * :return: The action definition.
   */
  static clearSavedEventsAction() {
    return {
      name: "clear_saved_events",
      description: "Take every saved event off the visitor's My plan at once, with the notes on the cards. It cannot be undone. Call it only when the visitor asks to remove all of them. "
        + "In the turn you call it, first call website_read_plan and wait for its result: this needs its current version, and results from earlier turns are not kept. "
        + "The browser asks the visitor to confirm, so do not ask in the chat. The site refuses a stale expectedVersion and an empty plan. Returns how many events it removed.",
      // "irreversible" makes the runtime open a confirmation dialog before execute runs.
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The version from website_read_plan in this turn.",
          },
        },
      },
      execute: SiteActions.clearSavedEvents,
    };
  }

  /**
   * Remove every saved event through the function the page's own "Remove all" uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: How many events were removed, or {ok: false, reason} when the site refuses.
   * :raises Error: Only on an unexpected failure; the runtime then reports "unknown".
   */
  static clearSavedEvents(args) {
    return App.page.clearPlan(args.expectedVersion);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
