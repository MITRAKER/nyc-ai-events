// Checks that runtime/ is the starter kit's browser runtime, byte for byte.
//   node --test tests/runtime.test.mjs
// tests/runtime-lock.json holds the git blob id of each file at the kit's commit. Anyone
// can compare that list with the kit itself:
//   git ls-files -s skills/agentify-website/runtime      (in a clone at that commit)
// It needs Node 22 or newer and no packages.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RUNTIME = resolve(fileURLToPath(new URL("../runtime/", import.meta.url)));
const LOCK = JSON.parse(readFileSync(new URL("./runtime-lock.json", import.meta.url), "utf8"));

/**
 * Give the id git gives a file's bytes.
 *
 * :param bytes: The file's bytes.
 * :return: The blob id, as 40 hex characters.
 */
function blobId(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * List every file under a folder.
 *
 * :param folder: The folder to read.
 * :return: The files' paths from RUNTIME, with "/" between the parts.
 */
function filesUnder(folder) {
  const found = [];
  for (const entry of readdirSync(folder, {withFileTypes: true})) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path));
    } else {
      found.push(relative(RUNTIME, path).split("\\").join("/"));
    }
  }
  return found;
}

test("the lock names the kit, its commit and its files", function lockShape() {
  assert.match(LOCK.commit, /^[0-9a-f]{40}$/);
  assert.equal(LOCK.source, "https://github.com/cognizant-ai-labs/agentic-web");
  assert.ok(Object.keys(LOCK.files).length > 30);
});

test("runtime/ holds the locked files and no others", function sameFiles() {
  assert.deepEqual(filesUnder(RUNTIME).sort(), Object.keys(LOCK.files).sort());
});

test("every runtime file is byte for byte the kit's", function sameBytes() {
  for (const [path, id] of Object.entries(LOCK.files)) {
    assert.equal(blobId(readFileSync(join(RUNTIME, path))), id, `runtime/${path} is not the kit's file.`);
  }
});
