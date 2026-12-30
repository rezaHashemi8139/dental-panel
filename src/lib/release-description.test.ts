import assert from "node:assert/strict";
import { test } from "node:test";
import { readReleaseDescription } from "./release-description.ts";

const INSTALLER = "MZ installer";
const release = {
  version: "0.2.0",
  minimumVersion: "0.1.0",
  notes: "سریع‌تر",
  pubDate: "2026-12-31T10:00:00Z",
  platforms: { "windows-x86_64": { file: "setup.exe", signature: "abc\n" } },
};

/** The file as the desktop's build writes it. */
function build(content: string, { mark = "DENTAL-RELEASE-1", length = Buffer.byteLength(content), installer = INSTALLER } = {}) {
  const size = Buffer.alloc(4);
  size.writeUInt32LE(length);
  return new Blob([installer, content, size, mark]);
}
const read = (changes: object, key = "windows-x86_64") =>
  readReleaseDescription(build(JSON.stringify({ ...release, ...changes })), key);

test("reads what the desktop's build writes, and where the installer ends", async () => {
  assert.deepEqual(await read({}), {
    version: "0.2.0",
    forced: false,
    notes: "سریع‌تر",
    signature: "abc",
    installerSize: INSTALLER.length,
  });
});

test("a build whose minimum is its own version is forced", async () => {
  assert.equal((await read({ minimumVersion: "0.2.0" }))?.forced, true);
  assert.equal((await read({ minimumVersion: "" }))?.forced, false);
});

test("a description without a signature for the system is refused", async () => {
  for (const content of ["MZ", "null", "[]", "1", "{}"])
    assert.equal(await readReleaseDescription(build(content), "windows-x86_64"), null);
  assert.equal(await read({ platforms: {} }), null);
  assert.equal(await read({ platforms: { "windows-x86_64": { file: "setup.exe", signature: "" } } }), null);
  assert.equal(await read({}, "linux-x86_64"), null);
});

test("a file without a whole description at its end is refused", async () => {
  const content = JSON.stringify(release);
  const files = [
    new Blob([]),
    new Blob([INSTALLER]),
    new Blob(["a plain installer, longer than the mark and the length"]),
    build(content, { mark: "DENTAL-RELEASE-2" }),
    build(content, { length: 0 }),
    build(content, { length: 0xffffffff }),
    build(content, { length: content.length * 2 }),
    build(content, { installer: "" }),
    build(" ".repeat(64 * 1024) + content),
  ];
  for (const file of files) assert.equal(await readReleaseDescription(file, "windows-x86_64"), null);
});
