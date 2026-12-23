// The response headers this site needs from its host, kept in one place.
//
//   node tools/hosting.mjs           writes _headers and vercel.json from the rules below
//   node tools/hosting.mjs --check   changes nothing; exit code 1 when a file is out of date
//
// _headers is for Netlify, Cloudflare Pages and hosts that read the same file.
// vercel.json is for Vercel. tools/serve.mjs sends the same headers on this computer, so
// what is tested here is what a host is asked to send. It needs Node 22 or newer and no
// packages.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Knows which response headers each of the site's paths needs, and writes them in the
 * formats that static hosts read.
 */
export class Hosting {
  /**
   * The site's folder: the parent of tools/.
   */
  static ROOT = resolve(fileURLToPath(new URL("../", import.meta.url)));

  /**
   * Other sites and tools read the public files, so any origin may fetch them. Nothing
   * else gets this header.
   */
  static OPEN = {"Access-Control-Allow-Origin": "*"};

  /**
   * The sandbox worker runs code the page hands it as a blob. It may load nothing and
   * call nothing.
   */
  static WORKER = {"Content-Security-Policy": "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"};

  /**
   * Only this site may put its pages in a frame. Another site could otherwise show the
   * page unseen under its own buttons and borrow a visitor's click on "Save it".
   * bridge/ is left out on purpose: partner sites load it in a hidden frame.
   */
  static NO_FRAME = {
    "Content-Security-Policy": "frame-ancestors 'self'",
    "X-Frame-Options": "SAMEORIGIN",
  };

  /**
   * A browser must not guess a file's type.
   */
  static EVERY = {"X-Content-Type-Options": "nosniff"};

  /**
   * Read the site's manifest.
   *
   * :return: The parsed agent-manifest.json.
   */
  static manifest() {
    return JSON.parse(readFileSync(resolve(Hosting.ROOT, "agent-manifest.json"), "utf8"));
  }

  /**
   * List the public files that other sites and tools read.
   *
   * :param manifest: The parsed agent-manifest.json.
   * :return: Their paths from the site's root, each starting with "/".
   */
  static publicFiles(manifest = Hosting.manifest()) {
    const files = ["/agent-manifest.json"];
    for (const network of manifest.networks) {
      files.push(`/${String(network.hocon).replace(/^\.\//, "")}`);
    }
    files.push("/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json");
    return files;
  }

  /**
   * Give the rules: which paths get which headers. A rule has "path" for one exact path,
   * "under" for every path that starts with it, or "all" for every path.
   *
   * :param manifest: The parsed agent-manifest.json.
   * :return: The rules, in the order the files list them.
   */
  static rules(manifest = Hosting.manifest()) {
    const rules = [{all: true, headers: Hosting.EVERY}];
    for (const path of Hosting.publicFiles(manifest)) {
      rules.push({path: path, headers: Hosting.OPEN});
    }
    rules.push({path: "/runtime/sandbox-worker.js", headers: Hosting.WORKER});
    rules.push({path: "/", headers: Hosting.NO_FRAME});
    rules.push({path: "/index.html", headers: Hosting.NO_FRAME});
    rules.push({under: "/tests/", headers: Hosting.NO_FRAME});
    return rules;
  }

  /**
   * Tell whether a rule covers a path.
   *
   * :param rule: One rule from rules().
   * :param path: The request's path, such as "/index.html".
   * :return: True when the rule's headers go on that path.
   */
  static covers(rule, path) {
    if (rule.all) {
      return true;
    }
    return rule.path !== undefined ? rule.path === path : path.startsWith(rule.under);
  }

  /**
   * Give the headers for one path, as tools/serve.mjs sends them.
   *
   * :param path: The request's path, such as "/index.html".
   * :param rules: The rules to apply.
   * :return: The headers by name.
   */
  static headersFor(path, rules = Hosting.rules()) {
    const headers = {};
    for (const rule of rules) {
      if (Hosting.covers(rule, path)) {
        Object.assign(headers, rule.headers);
      }
    }
    return headers;
  }

  /**
   * Write the rules as a _headers file.
   *
   * :param rules: The rules to write.
   * :return: The file's text.
   */
  static netlify(rules = Hosting.rules()) {
    const lines = [
      "# Made by tools/hosting.mjs: change the rules there, then run it again.",
      "# For Netlify, Cloudflare Pages and other hosts that read this file.",
    ];
    for (const rule of rules) {
      lines.push(rule.all ? "/*" : rule.path !== undefined ? rule.path : `${rule.under}*`);
      for (const [name, value] of Object.entries(rule.headers)) {
        lines.push(`  ${name}: ${value}`);
      }
    }
    return `${lines.join("\n")}\n`;
  }

  /**
   * Write the rules as a vercel.json file.
   *
   * :param rules: The rules to write.
   * :return: The file's text.
   */
  static vercel(rules = Hosting.rules()) {
    const entries = [];
    for (const rule of rules) {
      const headers = [];
      for (const [name, value] of Object.entries(rule.headers)) {
        headers.push({key: name, value: value});
      }
      entries.push({
        source: rule.all ? "/(.*)" : rule.path !== undefined ? rule.path : `${rule.under}(.*)`,
        headers: headers,
      });
    }
    // trailingSlash sends a folder asked for without its last slash on to the slash, as
    // tools/serve.mjs does: the page in tests/ names its files from its own folder.
    const config = {$schema: "https://openapi.vercel.sh/vercel.json", trailingSlash: true, headers: entries};
    return `${JSON.stringify(config, null, 2)}\n`;
  }

  /**
   * Give each hosting file's name and the text it should have.
   *
   * :return: The texts by file name.
   */
  static files() {
    const rules = Hosting.rules();
    return {"_headers": Hosting.netlify(rules), "vercel.json": Hosting.vercel(rules)};
  }

  /**
   * Write the hosting files, or with --check only compare them.
   *
   * :param args: The command line arguments.
   * :return: The exit code: 0, or 1 when --check finds a file out of date.
   */
  static main(args) {
    const checkOnly = args.includes("--check");
    let stale = 0;
    for (const [name, text] of Object.entries(Hosting.files())) {
      const file = resolve(Hosting.ROOT, name);
      let onDisk = null;
      try {
        onDisk = readFileSync(file, "utf8");
      } catch {
        // The file does not exist yet.
      }
      if (onDisk === text) {
        console.log(`${name}: up to date.`);
      } else if (checkOnly) {
        console.log(`${name}: out of date. Run node tools/hosting.mjs.`);
        stale++;
      } else {
        writeFileSync(file, text);
        console.log(`${name}: written.`);
      }
    }
    return stale ? 1 : 0;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = Hosting.main(process.argv.slice(2));
}
