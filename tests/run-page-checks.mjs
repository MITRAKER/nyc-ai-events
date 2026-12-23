// Runs tests/page-checks.js in a real, headless Chrome and prints the report.
//
//   node tests/run-page-checks.mjs
//   node tests/run-page-checks.mjs --chrome "C:/Program Files/Google/Chrome/Application/chrome.exe"
//   node tests/run-page-checks.mjs --url https://nyc-ai-events.vercel.app/
//
// It serves this site on this computer only, opens tests/index.html in a Chrome with a
// new, empty profile, and asks Chrome for the report until it is there. With --url it
// serves nothing and opens the tests/ page of a site that is already online. It needs Node 22
// or newer and Chrome, and no packages. It needs no AI key and sends nothing: a scripted model stands in for the
// provider. The exit code is 0 when every check passes, 1 when one fails, 2 on an error.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

/**
 * Serves the site's folder, runs the checks in Chrome and reports the result.
 */
class PageCheckRunner {
  /**
   * The site's folder: the parent of tests/.
   */
  static ROOT = resolve(fileURLToPath(new URL("../", import.meta.url)));

  /**
   * The content type for each kind of file the site has.
   */
  static TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".hocon": "text/plain; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
  };

  /**
   * Where Chrome usually is, by platform.
   */
  static CHROMES = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];

  /**
   * How long the checks get, in milliseconds, before the run counts as failed.
   */
  static LIMIT_MS = 90000;

  /**
   * How long Chrome gets, in milliseconds, to start and say where it listens.
   */
  static START_MS = 30000;

  /**
   * Answer one request with a file from the site's folder.
   *
   * :param request: The request.
   * :param response: The response.
   */
  static async serve(request, response) {
    try {
      const path = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
      let file = resolve(join(PageCheckRunner.ROOT, path));
      // Stay inside the site's folder.
      if (file !== PageCheckRunner.ROOT && !file.startsWith(PageCheckRunner.ROOT + sep)) {
        response.writeHead(403).end("Forbidden");
        return;
      }
      if ((await stat(file)).isDirectory()) {
        file = join(file, "index.html");
      }
      const body = await readFile(file);
      response.writeHead(200, {
        "Content-Type": PageCheckRunner.TYPES[extname(file).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      response.end(body);
    } catch (error) {
      response.writeHead(404).end("Not found");
    }
  }

  /**
   * Start the server on a free port of this computer.
   *
   * :return: The server, once it listens.
   */
  static listen() {
    const server = createServer(PageCheckRunner.serve);
    return new Promise((ready, failed) => {
      server.once("error", failed);
      server.listen(0, "127.0.0.1", () => ready(server));
    });
  }

  /**
   * Find Chrome: the --chrome argument, the CHROME_PATH variable, or a usual place.
   *
   * :param args: The command line arguments.
   * :return: The path to Chrome.
   * :raises Error: When no Chrome is found.
   */
  static chrome(args) {
    const flag = args.indexOf("--chrome");
    const given = flag >= 0 ? args[flag + 1] : process.env.CHROME_PATH;
    if (given) {
      if (!existsSync(given)) {
        throw new Error(`No Chrome at ${given}.`);
      }
      return given;
    }
    for (const path of PageCheckRunner.CHROMES) {
      if (existsSync(path)) {
        return path;
      }
    }
    throw new Error("Chrome was not found. Give its path with --chrome, or set CHROME_PATH.");
  }

  /**
   * Give the checks page of a site that is already served: the --url argument.
   *
   * :param args: The command line arguments.
   * :return: The address of that site's tests/ page, or null to serve this folder.
   * :raises Error: When the address is not a full http or https address.
   */
  static served(args) {
    const flag = args.indexOf("--url");
    if (flag < 0) {
      return null;
    }
    let site = null;
    try {
      site = new URL(args[flag + 1]);
    } catch (error) {
      throw new Error("--url needs a full address, such as https://example.org/.");
    }
    if (site.protocol !== "https:" && site.protocol !== "http:") {
      throw new Error("--url needs an http or https address.");
    }
    return new URL("tests/", site.href.endsWith("/") ? site.href : `${site.href}/`).href;
  }

  /**
   * Start a headless Chrome with an empty profile and wait until it says where its
   * debugging connection listens.
   *
   * :param chrome: The path to Chrome.
   * :param profile: An empty folder for Chrome's profile.
   * :return: The Chrome process and the address of its debugging connection.
   * :raises Error: When Chrome does not start in time.
   */
  static launch(chrome, profile) {
    const options = [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--window-size=1400,1000",
      `--user-data-dir=${profile}`,
      // Port 0 lets Chrome pick a free port, on this computer only.
      "--remote-debugging-port=0",
      "about:blank",
    ];
    const child = spawn(chrome, options, {stdio: ["ignore", "ignore", "pipe"]});
    return new Promise((started, failed) => {
      let said = "";
      const timer = setTimeout(() => {
        child.kill();
        failed(new Error(`Chrome did not start within ${PageCheckRunner.START_MS / 1000} seconds.`));
      }, PageCheckRunner.START_MS);
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk) => {
        said += chunk;
        const found = /DevTools listening on (ws:\/\/\S+)/.exec(said);
        if (found) {
          clearTimeout(timer);
          started({child: child, address: found[1]});
        }
      });
      child.once("error", (error) => {
        clearTimeout(timer);
        failed(error);
      });
      child.once("exit", () => {
        clearTimeout(timer);
        failed(new Error("Chrome closed before the checks began."));
      });
    });
  }

  /**
   * Connect to Chrome's debugging connection.
   *
   * :param address: The address Chrome printed.
   * :return: A function that sends one command and gives a promise of its result.
   * :raises Error: When the connection does not open.
   */
  static async connect(address) {
    const socket = new WebSocket(address);
    await new Promise((opened, failed) => {
      socket.addEventListener("open", opened, {once: true});
      socket.addEventListener("error", () => failed(new Error("Could not connect to Chrome.")), {once: true});
    });
    const waiting = new Map();
    let last = 0;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      const asked = waiting.get(message.id);
      if (!asked) {
        return;
      }
      waiting.delete(message.id);
      if (message.error) {
        asked.failed(new Error(message.error.message));
      } else {
        asked.done(message.result);
      }
    });
    return function send(method, params, sessionId) {
      return new Promise((done, failed) => {
        last += 1;
        waiting.set(last, {done: done, failed: failed});
        socket.send(JSON.stringify({id: last, method: method, params: params || {}, sessionId: sessionId}));
      });
    };
  }

  /**
   * Open tests/index.html in Chrome and ask for the report until the page has it.
   *
   * :param send: The function from connect().
   * :param url: The address of tests/index.html.
   * :return: The report.
   * :raises Error: When the page gives no report in time.
   */
  static async report(send, url) {
    const target = await send("Target.createTarget", {url: url});
    const session = await send("Target.attachToTarget", {targetId: target.targetId, flatten: true});
    const ask = {
      expression: "(document.querySelector('#results') || {dataset: {}}).dataset.json || ''",
      returnByValue: true,
    };
    const deadline = Date.now() + PageCheckRunner.LIMIT_MS;
    while (Date.now() < deadline) {
      await sleep(150);
      let json = "";
      try {
        json = (await send("Runtime.evaluate", ask, session.sessionId)).result.value || "";
      } catch (error) {
        // The page is still loading. Ask again.
      }
      if (json) {
        return JSON.parse(decodeURIComponent(json));
      }
    }
    throw new Error(`The page gave no report within ${PageCheckRunner.LIMIT_MS / 1000} seconds. Serve the site and open tests/index.html in a browser to see why.`);
  }

  /**
   * Print the report, one line for each check.
   *
   * :param report: The report from the page.
   */
  static print(report) {
    for (const result of report.results) {
      console.log(`${result.pass ? "ok  " : "FAIL"}  ${result.name}`);
      if (!result.pass) {
        console.log(`      ${result.reason}`);
      }
    }
    for (const note of report.notes) {
      console.log(`note  ${note}`);
    }
    console.log(report.failed
      ? `\n${report.failed} of ${report.results.length} page checks failed.`
      : `\nAll ${report.passed} page checks passed.`);
  }

  /**
   * Serve the site, run the checks and set the exit code.
   *
   * :param args: The command line arguments.
   */
  static async main(args) {
    let server = null;
    let profile = null;
    let browser = null;
    let send = null;
    try {
      const chrome = PageCheckRunner.chrome(args);
      let url = PageCheckRunner.served(args);
      if (url === null) {
        server = await PageCheckRunner.listen();
        url = `http://127.0.0.1:${server.address().port}/tests/index.html`;
      }
      profile = await mkdtemp(join(tmpdir(), "page-checks-"));
      browser = await PageCheckRunner.launch(chrome, profile);
      send = await PageCheckRunner.connect(browser.address);
      const report = await PageCheckRunner.report(send, url);
      PageCheckRunner.print(report);
      process.exitCode = report.failed ? 1 : 0;
    } catch (error) {
      console.error(`Could not run the page checks: ${error.message}`);
      process.exitCode = 2;
    } finally {
      if (send) {
        // Chrome closes itself. If it does not answer, the kill below ends it.
        await Promise.race([send("Browser.close").catch(() => {}), sleep(3000)]);
      }
      if (browser) {
        browser.child.kill();
      }
      if (server) {
        server.close();
        server.closeAllConnections();
      }
      if (profile) {
        // Chrome may still hold a file for a moment after it exits.
        await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 300}).catch(() => {});
      }
    }
  }
}

await PageCheckRunner.main(process.argv.slice(2));
