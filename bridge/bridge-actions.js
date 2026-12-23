// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// It imports the same rules and the same action definitions as the page: events-core.js
// touches no document, storage or network, and action-defs.js holds the names and inputs.
// So a partner's agent sees the same three tools as this site's own assistant.
import { nyNow, eventFor, search, communities, detail, today } from "../events-core.js";
import { ReadDefs } from "../action-defs.js";

/**
 * Shares this site's public reads with the partner sites that call its network.
 *
 * A partner's agent calls them from the partner's page. Each read runs here, in a hidden
 * frame on this site's origin, with this site's own code. They return only what the public
 * page shows to everyone: the events, the conferences and the communities.
 * Nothing here can see the page or what one visitor did on it. My plan, the visitor's
 * notes, resume and calendar stay in the visitor's own browser tab and are never shared.
 * The site shares no write: saving an event belongs to the visitor's own page.
 */
class BridgeActions {
  /**
   * The sites allowed to call these reads, as exact origins with the port.
   * It is empty, so no other site gets them yet. Every read uses this list unless the
   * site's owner chooses EVERY_SITE for it, so never put "*" here.
   */
  static CALLERS = [];

  /**
   * Every site on the web, for a read that returns only what the public page shows.
   * Set a read's callerOrigins to EVERY_SITE only when the site's owner has said yes for
   * that read.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads. The site shares no write.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.findEventsAction());
    actions.register(BridgeActions.getEventAction());
    actions.register(BridgeActions.listCommunitiesAction());
  }

  /**
   * Add what makes a definition a shared read.
   *
   * :param definition: The action's name, description and input, from action-defs.js.
   * :param execute: The function that runs it.
   * :return: The action definition for the bridge.
   */
  static shared(definition, execute) {
    return {
      ...definition,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      execute: execute,
    };
  }

  /**
   * Describe the shared read that finds events.
   *
   * :return: The action definition.
   */
  static findEventsAction() {
    return BridgeActions.shared(ReadDefs.findEvents(false), BridgeActions.findEvents);
  }

  /**
   * Find events with the site's own filter rules.
   *
   * :param args: The validated filters.
   * :return: Today's date and the matching events, or {ok: false, reason} for a bad date span.
   */
  static findEvents(args) {
    return search(args, nyNow());
  }

  /**
   * Describe the shared read of one event.
   *
   * :return: The action definition.
   */
  static getEventAction() {
    return BridgeActions.shared(ReadDefs.getEvent(false), BridgeActions.getEvent);
  }

  /**
   * Read one event in full.
   *
   * :param args: The validated arguments with event_id.
   * :return: The event, or {ok: false, reason} when the list has no such event.
   */
  static getEvent(args) {
    const now = nyNow();
    const event = eventFor(args.event_id);
    if (!event) {
      return {
        ok: false,
        reason: "No event on this list has that ID. Look the event up first and use its event_id.",
        field: "event_id",
      };
    }
    return {
      today: today(now),
      event: detail(event, now),
    };
  }

  /**
   * Describe the shared read of the communities that run the events.
   *
   * :return: The action definition.
   */
  static listCommunitiesAction() {
    return BridgeActions.shared(ReadDefs.listCommunities(), BridgeActions.listCommunities);
  }

  /**
   * List the communities.
   *
   * :param args: The validated arguments, with optional text.
   * :return: The communities with and without events now.
   */
  static listCommunities(args) {
    return communities(nyNow(), args.text);
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
