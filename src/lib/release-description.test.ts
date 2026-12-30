import assert from "node:assert/strict";
import { test } from "node:test";
import { parseReleaseDescription } from "./release-description.ts";

const release = {
  version: "0.2.0",
  minimumVersion: "0.1.0",
  notes: "Faster",
  pubDate: "2026-12-31T10:00:00Z",
  platforms: { "windows-x86_64": { file: "setup.exe", signature: "abc\n" } },
};
const parse = (changes: object) => parseReleaseDescription(JSON.stringify({ ...release, ...changes }));

test("reads what the desktop's build writes", () => {
  assert.deepEqual(parse({}), {
    version: "0.2.0",
    forced: false,
    notes: "Faster",
    file: "setup.exe",
    signature: "abc",
  });
});

test("a build whose minimum is its own version is forced", () => {
  assert.equal(parse({ minimumVersion: "0.2.0" })?.forced, true);
  assert.equal(parse({ minimumVersion: "" })?.forced, false);
});

test("anything else is refused", () => {
  for (const content of ["", "MZ", "null", "[]", "1", "{}"]) assert.equal(parseReleaseDescription(content), null);
  assert.equal(parse({ platforms: {} }), null);
  assert.equal(parse({ platforms: { "windows-x86_64": { file: "setup.exe", signature: "" } } }), null);
  assert.equal(parse({ platforms: { "darwin-aarch64": { file: "app.tar.gz", signature: "abc" } } }), null);
});
