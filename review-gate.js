// Shows a change to the visitor before it runs.
//
// The Open Agentic Web standard (MVP Profile 0.3, section 3.1) says the browser must show
// the visitor the destination and the arguments before a write. The reference runtime asks
// only before an action marked "irreversible": an action marked "write" runs at once. This
// file closes that gap for a site built on that runtime, and it changes no runtime file.
// It has no imports, so any such site can copy it as it is:
//
//   import { ReviewGate } from "./review-gate.js";
//   const gate = new ReviewGate({ask: showCard});        // showCard(proposal, found, signal)
//   export function registerActions(actions) {
//     const register = gate.wrap(actions.register);
//     register({name: "add_item", effect: "write", review: checkAdd, execute: addItem, ...});
//   }
//
// A read and an irreversible action pass through unchanged: the runtime already runs a
// read at once and asks before an irreversible action.
//
// For each write, in this order:
//   1. review(args), when the action has one, is the site's own check. It only looks. When
//      it returns {ok: false, ...}, that is the action's answer and no card opens. When it
//      returns {ok: true, unchanged: true}, there is nothing to agree to, so no card opens.
//   2. ask(proposal, found, signal) shows the visitor the action, this site's address, the
//      exact arguments and what review() found. Only true runs the change.
//   3. review(args) runs once more. If what the visitor agreed to is no longer the same,
//      the page changed while the card was open, and nothing runs. A check names what the
//      visitor agrees to in "binds"; without it, everything the check returned counts.
//   4. execute() gets a copy of the arguments the visitor saw.
// The visitor may choose not to be asked: allow(proposal) returns true for that. Nobody
// else can make that choice. With no ask function the gate fails closed: nothing runs.

/**
 * Wraps a site's write actions so that the visitor sees each change and agrees to it
 * before the action's own code runs.
 */
export class ReviewGate {
  /**
   * What an agent reads when the visitor said no.
   */
  static DECLINED = "The visitor said no on the page, so nothing changed. Do not try again unless they ask.";

  /**
   * What an agent reads when the page has no way to show the change.
   */
  static NO_CARD = "This page cannot show the change to the visitor right now, so nothing changed.";

  /**
   * What an agent reads when the runtime stopped waiting before the visitor answered.
   */
  static STOPPED = "The page stopped waiting for the visitor's answer, so nothing changed.";

  /**
   * What an agent reads when the page changed while the card was open.
   */
  static CHANGED = "The page changed while the visitor was deciding, so nothing changed. Read it again and ask the visitor again.";

  /**
   * How long a write may wait for the visitor, in milliseconds: the longest the runtime
   * allows. An action that names its own timeoutMs keeps it.
   */
  static WAIT_MS = 300000;

  /**
   * The card closes this long before the runtime's limit for the action. The agent then
   * reads that nothing changed. If the runtime's limit came first, the agent would read
   * "outcome unknown", though nothing ran.
   */
  static MARGIN_MS = 5000;

  /**
   * The gate of this page. A site's action module and its page code both import this
   * file, so they share this one gate: the action module wraps register() with it, and
   * the page code gives it the card to show.
   */
  static page = new ReviewGate();

  /**
   * Create a gate.
   *
   * :param options: ask, the function that shows the card and resolves to true for yes;
   *   allow, a function that returns true when the visitor chose not to be asked;
   *   origin, the site's address for the card; onDecision, a function that is told each
   *   answer. Each one may also be set later.
   */
  constructor(options = {}) {
    this.ask = options.ask || null;
    this.allow = options.allow || null;
    this.origin = options.origin || null;
    this.onDecision = options.onDecision || null;
    // One card at a time, in the order the calls arrived.
    this.queue = Promise.resolve();
  }

  /**
   * Wrap the runtime's register function.
   *
   * :param register: The runtime's register(definition).
   * :return: A register function that gates each write and passes the rest through.
   */
  wrap(register) {
    return definition => register(this.gate(definition));
  }

  /**
   * Gate one action definition.
   *
   * :param definition: The action definition, which may carry a review function.
   * :return: The definition for the runtime, without review. A write's execute is the
   *   gated one.
   */
  gate(definition) {
    const {review, ...rest} = definition;
    // The runtime's default effect is "write".
    if ((definition.effect || "write") !== "write") {
      return rest;
    }
    return {
      ...rest,
      timeoutMs: rest.timeoutMs || ReviewGate.WAIT_MS,
      execute: this.run.bind(this, definition),
    };
  }

  /**
   * Run one write: check it, show it, check it again, then run it.
   *
   * :param definition: The action definition, with execute and maybe review.
   * :param args: The arguments, which the runtime has already validated.
   * :param context: The runtime's context for the call, with requestId and signal.
   * :return: The action's own result, the site's refusal, or {ok: false, declined: true,
   *   reason} when the visitor did not agree.
   */
  async run(definition, args, context = {}) {
    // The runtime counts the action's time from here, so the card's limit does too.
    const until = Date.now() + Math.max(1000, (definition.timeoutMs || ReviewGate.WAIT_MS) - ReviewGate.MARGIN_MS);
    const proposal = this.propose(definition, args, context);
    const found = await ReviewGate.look(definition, proposal);
    if (found.ok === false) {
      return found;
    }
    if (found.unchanged === true) {
      // Nothing would change, so there is nothing to agree to.
      return definition.execute(ReviewGate.copy(proposal.arguments), context);
    }
    if (this.allowed(proposal)) {
      this.tell(proposal, "not asked", found);
    } else {
      const answer = await this.inTurn(this.answer.bind(this, proposal, found, context.signal, until));
      if (answer !== "yes") {
        this.tell(proposal, answer, found);
        return {
          ok: false,
          declined: true,
          reason: answer === "no" ? ReviewGate.DECLINED : answer === "stopped" ? ReviewGate.STOPPED : ReviewGate.NO_CARD,
        };
      }
      // The visitor agreed to what the card showed. Run it only if that is still what
      // the change would do.
      const again = await ReviewGate.look(definition, proposal);
      if (again.ok === false) {
        this.tell(proposal, "changed", found);
        return again;
      }
      if (ReviewGate.print(again) !== ReviewGate.print(found)) {
        this.tell(proposal, "changed", found);
        return {
          ok: false,
          reason: ReviewGate.CHANGED,
        };
      }
      this.tell(proposal, "yes", found);
    }
    return definition.execute(ReviewGate.copy(proposal.arguments), context);
  }

  /**
   * Describe the call as the visitor will see it. The arguments are a frozen copy, so
   * nothing can change them between the visitor's look and the run.
   *
   * :param definition: The action definition.
   * :param args: The validated arguments.
   * :param context: The runtime's context for the call.
   * :return: The proposal: action, description, effect, origin, arguments and requestId.
   */
  propose(definition, args, context) {
    return Object.freeze({
      action: definition.name,
      description: definition.description,
      effect: "write",
      origin: this.origin || (typeof location === "undefined" ? null : location.origin),
      arguments: ReviewGate.freeze(ReviewGate.copy(args === undefined ? {} : args)),
      requestId: context.requestId || null,
    });
  }

  /**
   * Run the site's own check for a proposal.
   *
   * :param definition: The action definition.
   * :param proposal: The proposal from propose().
   * :return: What review() returned, or {ok: true} for an action with no review.
   */
  static async look(definition, proposal) {
    if (typeof definition.review !== "function") {
      return {
        ok: true,
      };
    }
    const found = await definition.review(ReviewGate.copy(proposal.arguments));
    // A check that returns nothing found no reason to refuse.
    return found === null || typeof found !== "object" ? {ok: true} : found;
  }

  /**
   * Give what the visitor agrees to, as text, so two looks compare with ===. A check may
   * name it in "binds", such as the item and the version of the list it was read from.
   * Without "binds" it is everything the check returned.
   *
   * :param found: What review() returned.
   * :return: The text to compare.
   */
  static print(found) {
    return JSON.stringify(Object.hasOwn(found, "binds") ? found.binds : found);
  }

  /**
   * Tell whether the visitor chose not to be asked about this proposal.
   *
   * :param proposal: The proposal.
   * :return: True only when allow() returns exactly true.
   */
  allowed(proposal) {
    try {
      return typeof this.allow === "function" && this.allow(proposal) === true;
    } catch (error) {
      // A broken setting must never skip the card.
      return false;
    }
  }

  /**
   * Run one job after the jobs that came before it, so two cards never show at once.
   *
   * :param job: A function that returns a promise.
   * :return: The job's own promise.
   */
  inTurn(job) {
    const next = this.queue.then(job, job);
    this.queue = next.then(ReviewGate.nothing, ReviewGate.nothing);
    return next;
  }

  /**
   * Show the card and wait for the visitor.
   *
   * :param proposal: The proposal.
   * :param found: What the site's check found.
   * :param signal: The runtime's AbortSignal for the call, which fires when the runtime
   *   stops waiting. The card must close then, and nothing runs.
   * :param until: The time, in milliseconds, when the card closes by itself.
   * :return: A promise of "yes", "no", "stopped" or "no card". It never rejects.
   */
  answer(proposal, found, signal, until) {
    if (typeof this.ask !== "function") {
      return Promise.resolve("no card");
    }
    if ((signal && signal.aborted) || until <= Date.now()) {
      return Promise.resolve("stopped");
    }
    return new Promise(this.waitForAnswer.bind(this, proposal, found, signal, until));
  }

  /**
   * The body of answer()'s promise.
   *
   * :param proposal: The proposal.
   * :param found: What the site's check found.
   * :param signal: The runtime's AbortSignal, or undefined.
   * :param until: The time, in milliseconds, when the card closes by itself.
   * :param resolve: Receives "yes", "no", "stopped" or "no card".
   */
  waitForAnswer(proposal, found, signal, until, resolve) {
    const closer = new AbortController();
    let done = false;
    let timer = null;
    const finish = function finish(answer) {
      if (!done) {
        done = true;
        clearTimeout(timer);
        if (signal) {
          signal.removeEventListener("abort", stop);
        }
        resolve(answer);
      }
    };
    const stop = function stop() {
      // Close the card first, so the visitor cannot agree to something nobody waits for.
      closer.abort();
      finish("stopped");
    };
    if (signal) {
      signal.addEventListener("abort", stop, {once: true});
    }
    timer = setTimeout(stop, Math.max(0, until - Date.now()));
    let shown;
    try {
      shown = Promise.resolve(this.ask(proposal, found, closer.signal));
    } catch (error) {
      shown = Promise.reject(error);
    }
    shown.then(function answered(yes) {
      // Only exactly true is a yes.
      finish(yes === true ? "yes" : "no");
    }, function broken(error) {
      // A card that cannot be shown is never a yes.
      console.error("The page could not show the change", error);
      finish("no card");
    });
  }

  /**
   * Report one answer to onDecision, for a list the visitor can read.
   *
   * :param proposal: The proposal.
   * :param answer: "yes", "no", "stopped", "no card", "changed" or "not asked".
   * :param found: What the site's check found before the card opened.
   */
  tell(proposal, answer, found) {
    if (typeof this.onDecision !== "function") {
      return;
    }
    try {
      this.onDecision({
        action: proposal.action,
        arguments: proposal.arguments,
        requestId: proposal.requestId,
        answer: answer,
        found: found,
        at: Date.now(),
      });
    } catch (error) {
      console.error("Could not record the visitor's answer", error);
    }
  }

  /**
   * Copy plain data. An action's arguments are JSON, which the runtime has validated.
   *
   * :param value: The data.
   * :return: A deep copy that shares nothing with the original.
   */
  static copy(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  /**
   * Freeze plain data all the way down.
   *
   * :param value: The data.
   * :return: The same data, frozen.
   */
  static freeze(value) {
    if (value !== null && typeof value === "object") {
      for (const key of Object.keys(value)) {
        ReviewGate.freeze(value[key]);
      }
      Object.freeze(value);
    }
    return value;
  }

  /**
   * Return nothing. The queue keeps going after a job, whatever the job returned.
   */
  static nothing() {
    return undefined;
  }
}
