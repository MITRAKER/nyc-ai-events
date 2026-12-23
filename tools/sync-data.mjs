// Copies the event lists out of the original events app (one HTML file) into
// events-data.js. Run it after the weekly check of the list, from the site folder:
//   node tools/sync-data.mjs <path to new-york-ai-events.html>
// It changes only events-data.js. The page's rules live in events-core.js and app.js.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
if (!process.argv[2]) {
  console.error("Usage: node tools/sync-data.mjs <path to new-york-ai-events.html>");
  process.exit(2);
}
const source = resolve(process.argv[2]);
const target = resolve(here, "../events-data.js");

const html = readFileSync(source, "utf8");
const start = html.indexOf("const APP=");
const lastList = html.indexOf("const K=[", start);
const close = /\r?\n\];/.exec(html.slice(lastList));
if (start < 0 || lastList < 0 || !close) {
  console.error("The event lists were not found in " + source);
  process.exit(1);
}
const lists = html
  .slice(start, lastList + close.index + close[0].length)
  .replace(/\r\n/g, "\n")
  .replace(/^const /gm, "export const ");
const updated = /last updated on ([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(html)?.[1] || "";

const text =
  "// The event lists of New York AI Events. Made by tools/sync-data.mjs: do not edit by hand.\n" +
  "// Every row is public: it is what the page shows on its cards.\n" +
  lists +
  "\n// the day the lists were last checked\n" +
  "export const UPDATED=" + JSON.stringify(updated) + ";\n";
writeFileSync(target, text);

// Read the new file back and check its shape, so a broken copy is noticed here.
const data = await import(pathToFileURL(target).href + "?t=" + Date.now());
const isTime = (v) => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v);
const bad = [];
for (const row of data.E) {
  if (!(row.length >= 10 && row.length <= 13 && isTime(row[0]) && isTime(row[1]) && /^https:\/\//.test(row[5]))) {
    bad.push("event: " + row[4]);
  }
}
for (const row of data.K) {
  if (!(row.length >= 12 && isTime(row[0]) && isTime(row[1]) && /^https:\/\//.test(row[4]))) {
    bad.push("conference: " + row[3]);
  }
}
for (const row of data.C) {
  if (!(typeof row[1] === "string" && Array.isArray(row[2]) && Array.isArray(row[3]))) {
    bad.push("community: " + row[1]);
  }
}
if (bad.length) {
  console.error("These rows look wrong:\n" + bad.join("\n"));
  process.exit(1);
}
console.log(
  `events-data.js: ${data.E.length} events, ${data.K.length} conferences, ` +
    `${data.C.length + data.N.length} communities, last updated ${data.UPDATED || "(no date found)"}.`,
);
