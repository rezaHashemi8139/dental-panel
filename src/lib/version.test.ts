import assert from "node:assert/strict";
import { test } from "node:test";
import { isNewerVersion, nextVersion } from "./version.ts";

test("versions are compared as numbers", () => {
  assert.equal(isNewerVersion("0.10.0", "0.9.9"), true);
  assert.equal(isNewerVersion("0.9.9", "0.10.0"), false);
  assert.equal(isNewerVersion("1.0.0", "1.0.0"), false);
  assert.equal(isNewerVersion("0.0.1", undefined), true);
});

test("the next version raises the last number", () => {
  assert.equal(nextVersion("1.2.9", "1.0.0"), "1.2.10");
  assert.equal(nextVersion(undefined, "1.0.0"), "1.0.0");
});
