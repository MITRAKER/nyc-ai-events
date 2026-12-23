// Loads the site in a frame, runs tests/page-checks.js inside it, and shows the report.
// tests/run-page-checks.mjs reads the report from the "results" element.

/**
 * Shows the page checks' report on tests/index.html.
 */
class Harness {
  /**
   * Start the checks in the framed site, now or once it has loaded.
   */
  static start() {
    const frame = document.querySelector("#site");
    addEventListener("message", Harness.receive);
    if (frame.contentDocument && frame.contentDocument.readyState === "complete" && frame.contentWindow.location.href !== "about:blank") {
      Harness.inject();
    } else {
      frame.addEventListener("load", Harness.inject, {once: true});
    }
  }

  /**
   * Add the checks to the framed site as one of its own module scripts. The site's
   * content policy runs only scripts from the site's own address, and this is one.
   */
  static inject() {
    const page = document.querySelector("#site").contentDocument;
    const script = page.createElement("script");
    script.type = "module";
    script.src = new URL("run-in-page.js", import.meta.url).href;
    script.addEventListener("error", Harness.show.bind(null, {
      passed: 0,
      failed: 1,
      results: [{name: "the checks load", pass: false, reason: "tests/run-in-page.js or a file it imports did not load."}],
      notes: [],
    }));
    page.head.append(script);
  }

  /**
   * Take the report the framed site posts.
   *
   * :param event: The message event.
   */
  static receive(event) {
    if (event.origin !== location.origin || !event.data || event.data.type !== "page-checks") {
      return;
    }
    Harness.show(event.data.report);
  }

  /**
   * Show the report as a list, and keep it as data for the Node runner.
   *
   * :param report: The report from PageChecks.run().
   */
  static show(report) {
    const summary = document.querySelector("#summary");
    summary.textContent = report.failed
      ? `${report.failed} of ${report.results.length} checks failed.`
      : `All ${report.passed} checks passed.`;
    summary.dataset.state = report.failed ? "fail" : "pass";
    const list = document.querySelector("#list");
    list.replaceChildren();
    for (const result of report.results) {
      const row = document.createElement("li");
      row.dataset.state = result.pass ? "pass" : "fail";
      row.textContent = `${result.pass ? "Pass" : "FAIL"}: ${result.name}`;
      if (!result.pass) {
        const reason = document.createElement("p");
        reason.textContent = result.reason;
        row.append(reason);
      }
      list.append(row);
    }
    const notes = document.querySelector("#notes");
    notes.replaceChildren();
    for (const note of report.notes) {
      const row = document.createElement("li");
      row.textContent = note;
      notes.append(row);
    }
    const results = document.querySelector("#results");
    results.dataset.json = encodeURIComponent(JSON.stringify(report));
    document.title = report.failed ? "FAIL: page checks" : "Pass: page checks";
  }
}

Harness.start();
