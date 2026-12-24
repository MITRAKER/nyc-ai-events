// Checks the headers the site asks its host to send, and the local server that sends them.
//   node --test tests/hosting.test.mjs
// It needs Node 22 or newer and no packages. It starts the local server on a free port of
// this computer and stops it at the end.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { Hosting } from "../tools/hosting.mjs";
import { SiteServer } from "../tools/serve.mjs";

const CORS = "access-control-allow-origin";
const CSP = "content-security-policy";
const FRAME = "x-frame-options";

let server = null;
let base = "";

/**
 * Start the local server on a free port.
 */
async function startServer() {
  server = await SiteServer.start(0);
  base = `http://${SiteServer.HOST}:${server.address().port}`;
}

/**
 * Stop the local server.
 */
function stopServer() {
  server.close();
}

/**
 * Ask the server for a path exactly as written. fetch() would tidy ".." away first.
 *
 * :param path: The raw request path.
 * :return: The response's status code and body.
 */
function rawGet(path) {
  return new Promise(function ask(resolveGet, rejectGet) {
    const outgoing = request({host: SiteServer.HOST, port: server.address().port, path: path}, function got(response) {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", function more(chunk) {
        body += chunk;
      });
      response.on("end", function done() {
        resolveGet({status: response.statusCode, body: body});
      });
    });
    outgoing.on("error", rejectGet);
    outgoing.end();
  });
}

before(startServer);
after(stopServer);

test("the hosting files on disk are made from the current rules", function current() {
  for (const [name, text] of Object.entries(Hosting.files())) {
    assert.equal(readFileSync(resolve(Hosting.ROOT, name), "utf8"), text, `${name} is out of date. Run node tools/hosting.mjs.`);
  }
});

test("every public file exists and is the manifest's own list", function publicFiles() {
  const files = Hosting.publicFiles();
  assert.equal(files.length, 6);
  assert.ok(files.includes("/nyc_ai_events.network.json"));
  for (const path of files) {
    assert.ok(existsSync(resolve(Hosting.ROOT, `.${path}`)), `${path} is missing.`);
  }
});

test("only the public files may be read by other sites", async function cors() {
  for (const path of Hosting.publicFiles()) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get(CORS), "*", path);
  }
  for (const path of ["/", "/index.html", "/app.js", "/site.js", "/review-gate.js", "/page-record.js", "/demo-model.js", "/events-data.js", "/bridge/action-bridge.html", "/runtime/index.js"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get(CORS), null, path);
  }
});

test("the sandbox worker may load nothing and call nothing", async function worker() {
  const response = await fetch(`${base}/runtime/sandbox-worker.js`);
  assert.equal(response.headers.get(CSP), "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'");
  assert.ok(response.headers.get("content-type").startsWith("text/javascript"));
});

test("only this site may frame its pages, and partner sites may still frame the bridge", async function frames() {
  for (const path of ["/", "/index.html", "/tests/", "/tests/index.html"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get(CSP), "frame-ancestors 'self'", path);
    assert.equal(response.headers.get(FRAME), "SAMEORIGIN", path);
  }
  const bridge = await fetch(`${base}/bridge/action-bridge.html`);
  assert.equal(bridge.status, 200);
  assert.equal(bridge.headers.get(CSP), null);
  assert.equal(bridge.headers.get(FRAME), null);
});

test("every answer says not to guess the file type, and nothing is cached", async function everyAnswer() {
  for (const path of ["/", "/app.css", "/agent-manifest.json", "/nothing-here"]) {
    const response = await fetch(base + path);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(response.headers.get("cache-control"), "no-store", path);
  }
});

test("the server sends only files inside the site's folder", async function insideOnly() {
  for (const path of ["/nothing-here", "/..%2f..%2f..%2fWindows/win.ini", "/tools/..%5c..%5c..%5c..%5cWindows%5cwin.ini", "/%"]) {
    const response = await fetch(base + path);
    assert.ok([400, 404].includes(response.status), `${path} answered ${response.status}`);
  }
  for (const path of ["/../../../../Windows/win.ini", "/tools/../../../../Windows/win.ini", "/..\\..\\..\\..\\Windows\\win.ini"]) {
    const answer = await rawGet(path);
    assert.equal(answer.status, 404, `${path} answered ${answer.status}`);
  }
  // A path with ".." that stays inside the folder is an ordinary request.
  const inside = await rawGet("/tools/../agent-manifest.json");
  assert.equal(inside.status, 200);
  assert.equal(JSON.parse(inside.body).brand, "New York AI Events Assistant");
  const post = await fetch(`${base}/index.html`, {method: "POST"});
  assert.equal(post.status, 405);
});

test("a folder asked for without its last slash is sent on to the slash", async function slash() {
  const response = await fetch(`${base}/tests`, {redirect: "manual"});
  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), "/tests/");
});

test("a rule covers one path, the paths under a folder, or every path", function covers() {
  assert.equal(Hosting.covers({path: "/index.html", headers: {}}, "/index.html"), true);
  assert.equal(Hosting.covers({path: "/index.html", headers: {}}, "/index.html.bak"), false);
  assert.equal(Hosting.covers({under: "/tests/", headers: {}}, "/tests/harness.js"), true);
  assert.equal(Hosting.covers({under: "/tests/", headers: {}}, "/testsuite"), false);
  assert.equal(Hosting.covers({all: true, headers: {}}, "/anything"), true);
});

test("vercel.json and _headers name the same paths and headers", function sameRules() {
  const vercel = JSON.parse(Hosting.vercel());
  const netlify = Hosting.netlify();
  // Vercel is asked for the same redirect the local server sends for "/tests".
  assert.equal(vercel.trailingSlash, true);
  assert.equal(vercel.headers.length, Hosting.rules().length);
  for (const entry of vercel.headers) {
    const path = entry.source.replace("(.*)", "*");
    assert.ok(netlify.includes(`\n${path}\n`), `_headers lacks ${path}`);
    for (const header of entry.headers) {
      assert.ok(netlify.includes(`  ${header.key}: ${header.value}\n`), `_headers lacks ${header.key}`);
    }
  }
});
