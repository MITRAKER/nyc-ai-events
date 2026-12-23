// The names, descriptions and inputs of this site's read actions.
// site-actions.js (the page) and bridge/bridge-actions.js (other agent sites) both build their
// read actions from this file, so an agent sees the same tool wherever the network runs.
// A model reads each description to choose a tool, so the rules for a tool are written here
// and not in the agents' instructions.
import { WORDS } from "./events-core.js";

/**
 * Describes the read actions, without saying where they run.
 */
export class ReadDefs {
  /**
   * The filters an agent can set. The page's chips have the same choices.
   */
  static FILTERS = {
    text: {
      type: "string",
      maxLength: 80,
      description: "Words that must all be in the event's name, description, place, price or host, such as \"agents\" or \"Brooklyn\". One or two words work best. Leave out for every event.",
    },
    kind: {
      type: "string",
      enum: WORDS.kind,
      default: "any",
      description: "see_projects: good for seeing what people build. meet_founders: good for meeting founders. both: only events good for both.",
    },
    hackathons: {
      type: "string",
      enum: WORDS.hackathons,
      default: "no_filter",
      description: "Only hackathons: all of them, those with free entry, those with cash prizes, or those with $100,000 or more in prizes.",
    },
    present_slot: {
      type: "string",
      enum: WORDS.present_slot,
      default: "no_filter",
      description: "Only events where the visitor can present their own work: any slot, a demo, a pitch or a talk.",
    },
    free_only: {
      type: "boolean",
      default: false,
      description: "Leave out events with a known price above $0. Events that show no price stay.",
    },
    online_only: {
      type: "boolean",
      default: false,
      description: "Only events the visitor can join online.",
    },
    top_picks_only: {
      type: "boolean",
      default: false,
      description: "Only this site's top picks.",
    },
    hide_full: {
      type: "boolean",
      default: false,
      description: "Leave out events that are full.",
    },
  };

  /**
   * Describe the read that finds events.
   *
   * :param onPage: True for the page's own action, which also knows what the visitor saved.
   * :return: The action definition without execute.
   */
  static findEvents(onPage) {
    return {
      name: "find_events",
      description: "Find AI events, hackathons and conferences on this site's list, from today on, in New York City and online. "
        + "Returns today's date in New York, the events that start in the date range, earliest first, with total and more, and up to 5 that are already open, which are mostly online hackathons with a deadline. "
        + "Each event has event_id, name, when, date, kind, where, price, getting_in, about and link"
        + (onPage ? ", and saved true when it is on the visitor's plan. " : ". ")
        + "For today, this week, this weekend, next month and the like, set period: the site knows today's date and you do not. For a named day or month, set from_date and to_date. "
        + "Call it before you answer any question about events, and again in each turn that needs it. It changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ...ReadDefs.FILTERS,
          period: {
            type: "string",
            enum: WORDS.period,
            default: "any_time",
            description: "When the events start, counted from today in New York. A week runs Monday to Sunday, and this_week starts today.",
          },
          from_date: {
            type: "string",
            format: "date",
            description: "First day an event may start, as YYYY-MM-DD. It wins over period. Default: today.",
          },
          to_date: {
            type: "string",
            format: "date",
            description: "Last day an event may start, as YYYY-MM-DD. It wins over period. Default: no end.",
          },
          conferences: {
            type: "string",
            enum: WORDS.conferences,
            default: "with_events",
            description: "Big paid conferences: listed with the events, only conferences, or hidden.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 25,
            default: 10,
            description: "How many events to return.",
          },
          page: {
            type: "integer",
            minimum: 1,
            maximum: 20,
            default: 1,
            description: "Page 2 gives the next events when more is above 0.",
          },
        },
      },
    };
  }

  /**
   * Describe the read of one event.
   *
   * :param onPage: True for the page's own action.
   * :return: The action definition without execute.
   */
  static getEvent(onPage) {
    return {
      name: "get_event",
      description: "Read one event in full: its whole description, start and end time in New York, place, price, how to get in, prizes, how to present there and its link"
        + (onPage ? ", and whether the visitor saved it. " : ". ")
        + "Takes an event_id from website_find_events. Call it when the visitor wants more about one event. It changes nothing.",
      effect: "read",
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
    };
  }

  /**
   * Describe the read of the communities that run the events.
   *
   * :return: The action definition without execute.
   */
  static listCommunities() {
    return {
      name: "list_communities",
      description: "List who runs the events: AI companies and New York groups with events now, each with its link, its number of coming events and its next event, and the communities with no New York event right now. "
        + "Call it when the visitor asks about hosts, groups or communities, or where new events appear. It changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          text: {
            type: "string",
            maxLength: 60,
            description: "Words that must be in the community's name or description, such as \"OpenAI\". Leave out for all of them.",
          },
        },
      },
    };
  }
}
