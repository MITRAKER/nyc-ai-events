// Runs the page checks inside the site's own page and hands the report to the page that
// framed it. tests/harness.js adds this file to the framed site.
import { PageChecks } from "./page-checks.js";

let report = null;
try {
  report = await PageChecks.run();
} catch (error) {
  report = {
    passed: 0,
    failed: 1,
    results: [
      {
        name: "the checks start",
        pass: false,
        reason: String(error && error.message ? error.message : error),
      },
    ],
    notes: [],
  };
}
window.parent.postMessage({type: "page-checks", report: report}, location.origin);
