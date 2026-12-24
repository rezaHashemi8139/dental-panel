import assert from "node:assert/strict";
import { test } from "node:test";
import { topicFilterWorks } from "./ai-topic-filter.ts";

const none = new Uint8Array();
const chosen = new Uint8Array(16).fill(1);
const other = new Uint8Array(16).fill(2);

const works = (decisionEngineEnabled: boolean, decisionModelId: Uint8Array, effectiveModelId: Uint8Array) =>
  topicFilterWorks({ decisionEngineEnabled, decisionModelId }, { effectiveModelId });

test("the filter works with the chosen model", () => {
  assert.equal(works(true, chosen, new Uint8Array(chosen)), true);
});

test("another model never stands in for the chosen one", () => {
  assert.equal(works(true, chosen, other), false);
});

test("without a usable or a chosen model there is no filter", () => {
  assert.equal(works(true, chosen, none), false);
  assert.equal(works(true, none, other), false);
  assert.equal(works(true, none, none), false);
});

test("switched off, the chosen model is not asked", () => {
  assert.equal(works(false, chosen, chosen), false);
});
