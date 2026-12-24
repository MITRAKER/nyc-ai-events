// Keeps what the page's own code really did while an AI model worked.
//
// A model writes its answer in its own words. It can say that it saved something when the
// visitor said no, and it can say nothing at all. The page does not have to trust that
// text, because its own functions know what they did. This file keeps each real run of
// them, in order, so the page can say what changed in its own words after each answer.
// It has no imports and touches no document, storage or network, so any site can copy it
// as it is:
//
//   import { PageRecord } from "./page-record.js";
//   const record = new PageRecord();
//   export function registerActions(actions) {
//     const register = record.wrap(actions.register);
//     register({name: "add_item", effect: "write", execute: addItem, ...});
//   }
//   // After each answer of the model:
//   const entries = record.take();
//
// With review-gate.js, watch each action before the gate gets it. A change the visitor
// said no to never ran, so it is not in the record:
//
//   const gated = gate.wrap(actions.register);
//   const register = definition => gated(record.watch(definition));
//
// The entries, oldest first:
//   {kind: "ran", action, effect, arguments, result, at}       the action's own code ran
//   {kind: "ran", action, effect, arguments, error, at}        it ran and failed
//   {kind: "refused", action, effect, arguments, result, at}   the site's own check,
//                                                              review(), returned
//                                                              {ok: false}: nothing ran
//   and whatever the site adds with note(), such as the visitor's answer to a card.
// A run whose result says {ok: false} is still a run: the action's own code refused. The
// record does not judge a result. It only keeps it.

/**
 * Records each real run of a site's actions, so the page can report what happened without
 * reading a word of the model's answer.
 */
export class PageRecord {
  /**
   * The most entries one record keeps. When there are more, the oldest go first.
   */
  static MOST = 200;

  /**
   * The record of this page. A site's action module and its page code both import this
   * file, so they share this one record: the action module watches each action with it,
   * and the page code takes the entries after each answer.
   */
  static page = new PageRecord();

  /**
   * Create a record.
   *
   * :param options: most, the number of entries to keep. The default is MOST.
   */
  constructor(options = {}) {
    this.most = options.most || PageRecord.MOST;
    this.entries = [];
  }

  /**
   * Wrap the runtime's register function.
   *
   * :param register: The runtime's register(definition), or a gate's wrapped one.
   * :return: A register function that watches each action it is given.
   */
  wrap(register) {
    return definition => register(this.watch(definition));
  }

  /**
   * Watch one action definition.
   *
   * :param definition: The action definition, which may carry a review function.
   * :return: A copy of the definition. Its execute records each real run. Its review,
   *   when the action has one, records each refusal. Everything else is the same.
   */
  watch(definition) {
    const watched = {
      ...definition,
      execute: this.run.bind(this, definition),
    };
    if (typeof definition.review === "function") {
      watched.review = this.look.bind(this, definition);
    }
    return watched;
  }

  /**
   * Run the action's own code and record what it did. A result that is not a promise is
   * returned at once, as the action's own code returns it.
   *
   * :param definition: The action definition.
   * :param args: The arguments of the call.
   * :param context: The runtime's context for the call.
   * :return: What the action's own code returned.
   * :raises Error: Whatever the action's own code throws, after it is recorded.
   */
  run(definition, args, context) {
    // Copy the arguments first, so the record holds what the call was given.
    const given = PageRecord.copy(args);
    let result;
    try {
      result = definition.execute(args, context);
    } catch (error) {
      return this.failed(definition, given, error);
    }
    if (PageRecord.waits(result)) {
      return result.then(this.ran.bind(this, definition, given), this.failed.bind(this, definition, given));
    }
    return this.ran(definition, given, result);
  }

  /**
   * Record a run that returned.
   *
   * :param definition: The action definition.
   * :param args: A copy of the arguments.
   * :param result: What the action's own code returned.
   * :return: The same result.
   */
  ran(definition, args, result) {
    this.note({
      kind: "ran",
      action: definition.name,
      effect: definition.effect || "write",
      arguments: args,
      result: PageRecord.copy(result),
    });
    return result;
  }

  /**
   * Record a run that threw, and throw the same error again.
   *
   * :param definition: The action definition.
   * :param args: A copy of the arguments.
   * :param error: What the action's own code threw.
   * :raises Error: The same error, always.
   */
  failed(definition, args, error) {
    this.note({
      kind: "ran",
      action: definition.name,
      effect: definition.effect || "write",
      arguments: args,
      error: String(error && error.message ? error.message : error),
    });
    throw error;
  }

  /**
   * Run the site's own check and record a refusal. A check only looks, so a refusal means
   * that nothing ran.
   *
   * :param definition: The action definition, with a review function.
   * :param args: The arguments of the call.
   * :return: What review() returned, unchanged.
   */
  look(definition, args) {
    const given = PageRecord.copy(args);
    const found = definition.review(args);
    if (PageRecord.waits(found)) {
      return found.then(this.checked.bind(this, definition, given));
    }
    return this.checked(definition, given, found);
  }

  /**
   * Record what a check found when it refused.
   *
   * :param definition: The action definition.
   * :param args: A copy of the arguments.
   * :param found: What review() returned.
   * :return: The same value.
   */
  checked(definition, args, found) {
    if (found !== null && typeof found === "object" && found.ok === false) {
      this.note({
        kind: "refused",
        action: definition.name,
        effect: definition.effect || "write",
        arguments: args,
        result: PageRecord.copy(found),
      });
    }
    return found;
  }

  /**
   * Add one entry. The site uses this for what only it knows, such as the visitor's
   * answer to a card, so that the record keeps it in order with the runs.
   *
   * :param entry: The entry: a kind and plain data. An entry with no time gets this
   *   moment's.
   * :return: The entry as kept.
   */
  note(entry) {
    const kept = {
      at: Date.now(),
      ...entry,
    };
    this.entries.push(kept);
    if (this.entries.length > this.most) {
      this.entries.splice(0, this.entries.length - this.most);
    }
    return kept;
  }

  /**
   * Give the entries so far and start an empty record.
   *
   * :return: The entries, oldest first.
   */
  take() {
    const taken = this.entries;
    this.entries = [];
    return taken;
  }

  /**
   * Copy plain data, so nothing that changes later can change the record.
   *
   * :param value: The data.
   * :return: A deep copy, undefined for undefined, or null when it is not plain data.
   */
  static copy(value) {
    if (value === undefined) {
      return undefined;
    }
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (error) {
      return null;
    }
  }

  /**
   * Tell whether a value is a promise, so that its result comes later.
   *
   * :param value: The value an action's own code returned.
   * :return: True for a promise or anything else with a then function.
   */
  static waits(value) {
    return value !== null
      && (typeof value === "object" || typeof value === "function")
      && typeof value.then === "function";
  }
}
