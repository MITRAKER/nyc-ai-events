// Serves this site on this computer, with the headers a real host must send.
//
//   node tools/serve.mjs               then open http://127.0.0.1:8080/
//   node tools/serve.mjs --port 9000
//
// Only this computer can reach it. It needs Node 22 or newer and no packages. The headers
// come from tools/hosting.mjs, the same rules that _headers and vercel.json are made from.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Hosting } from "./hosting.mjs";

/**
 * A small static file server for the site's folder.
 */
export class SiteServer {
  /**
   * The address to listen on: this computer only.
   */
  static HOST = "127.0.0.1";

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
   * Read the port from the command line.
   *
   * :param args: The command line arguments.
   * :return: The port, 8080 when none is given.
   * :raises Error: When the port is not a whole number from 1 to 65535.
   */
  static port(args) {
    const at = args.indexOf("--port");
    if (at < 0) {
      return 8080;
    }
    const port = Number(args[at + 1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("--port needs a whole number from 1 to 65535.");
    }
    return port;
  }

  /**
   * Find the file for a request path, inside the site's folder only.
   *
   * :param path: The decoded request path, such as "/tests/".
   * :return: {file} for a file, {redirect} for a folder asked for without its last
   *   slash, or {} when there is nothing to send.
   */
  static async find(path) {
    const file = resolve(join(Hosting.ROOT, path));
    if (file !== Hosting.ROOT && !file.startsWith(Hosting.ROOT + sep)) {
      return {};
    }
    let found = null;
    try {
      found = await stat(file);
    } catch {
      return {};
    }
    if (found.isFile()) {
      return {file: file};
    }
    if (!found.isDirectory()) {
      return {};
    }
    if (!path.endsWith("/")) {
      // Without the slash, the page's own relative links would point one folder up.
      return {redirect: `${path}/`};
    }
    try {
      const index = join(file, "index.html");
      return (await stat(index)).isFile() ? {file: index} : {};
    } catch {
      return {};
    }
  }

  /**
   * Answer one request.
   *
   * :param request: The incoming request.
   * :param response: The response to write.
   */
  static async answer(request, response) {
    let path = "/";
    try {
      path = decodeURIComponent(new URL(request.url, "http://site.invalid").pathname);
    } catch {
      SiteServer.refuse(response, 400, "Bad request");
      return;
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      SiteServer.refuse(response, 405, "Method not allowed");
      return;
    }
    const found = await SiteServer.find(path);
    if (found.redirect) {
      response.writeHead(308, {"Location": encodeURI(found.redirect), "Cache-Control": "no-store"});
      response.end();
      return;
    }
    if (!found.file) {
      SiteServer.refuse(response, 404, "Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": SiteServer.TYPES[extname(found.file).toLowerCase()] || "application/octet-stream",
      // Nothing is cached, so an edit shows on the next reload.
      "Cache-Control": "no-store",
      ...Hosting.headersFor(path),
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    createReadStream(found.file).on("error", SiteServer.drop.bind(null, response)).pipe(response);
  }

  /**
   * End a response whose file could not be read to the end.
   *
   * :param response: The response being written.
   */
  static drop(response) {
    response.destroy();
  }

  /**
   * Send a short plain-text refusal.
   *
   * :param response: The response to write.
   * :param status: The HTTP status code.
   * :param text: The words to send.
   */
  static refuse(response, status, text) {
    response.writeHead(status, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      ...Hosting.EVERY,
    });
    response.end(`${text}\n`);
  }

  /**
   * Start the server.
   *
   * :param port: The port to listen on.
   * :return: The server, once it is listening.
   */
  static start(port) {
    const server = createServer(SiteServer.answer);
    return new Promise(SiteServer.listen.bind(null, server, port));
  }

  /**
   * Listen, and settle the promise from start().
   *
   * :param server: The server to start.
   * :param port: The port to listen on.
   * :param resolveStart: Receives the server once it is listening.
   * :param rejectStart: Receives the error when the port cannot be used.
   */
  static listen(server, port, resolveStart, rejectStart) {
    server.once("error", rejectStart);
    server.listen(port, SiteServer.HOST, resolveStart.bind(null, server));
  }

  /**
   * Run from the command line.
   *
   * :param args: The command line arguments.
   */
  static async main(args) {
    try {
      const port = SiteServer.port(args);
      await SiteServer.start(port);
      console.log(`New York AI Events is at http://${SiteServer.HOST}:${port}/`);
      console.log(`Its page checks are at http://${SiteServer.HOST}:${port}/tests/`);
      console.log("Press Ctrl+C to stop.");
    } catch (error) {
      console.error(error.code === "EADDRINUSE" ? "That port is in use. Pick another with --port." : error.message);
      process.exitCode = 2;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await SiteServer.main(process.argv.slice(2));
}
