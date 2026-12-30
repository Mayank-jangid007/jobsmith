import { test } from "node:test";
import assert from "node:assert/strict";
import { findSavedAnswer, riskyDiff, type SavedAnswerLite } from "../src/match.ts";
import { scopeForQuestion } from "../src/scope.ts";

const bank: SavedAnswerLite[] = [
  { questionNorm: "do you require sponsorship", fieldKind: "select", answer: "No", scope: "PER_COUNTRY", country: "india" },
  { questionNorm: "willing to relocate", fieldKind: "radio", answer: "Yes", scope: "GLOBAL" },
  { questionNorm: "expected ctc", fieldKind: "text", answer: "5 LPA", scope: "PER_COMPANY", company: "Acme" },
];

test("riskyDiff: negation, number, country", () => {
  assert.equal(riskyDiff("do you require sponsorship", "do you not require sponsorship"), true);
  assert.equal(riskyDiff("5 years of react", "3 years of react"), true);
  assert.equal(riskyDiff("authorized to work in india", "authorized to work in us"), true);
  assert.equal(riskyDiff("willing to relocate", "willing to relocate"), false);
});

test("findSavedAnswer hit + guards", () => {
  assert.equal(findSavedAnswer(bank, { question: "Willing to relocate?",
    fieldKind: "radio", options: ["Yes", "No"] }).kind, "hit");
  assert.deepEqual(findSavedAnswer(bank, { question: "Do you not require sponsorship?",
    fieldKind: "select", country: "india" }), { kind: "ask", reason: "risky_diff" });
  assert.equal(findSavedAnswer(bank, { question: "Do you require sponsorship?",
    fieldKind: "select", country: "usa" }).kind, "ask");
  assert.equal(findSavedAnswer(bank, { question: "Expected CTC?",
    fieldKind: "text", company: "Other" }).kind, "ask");
  assert.equal(findSavedAnswer(bank, { question: "Willing to relocate?",
    fieldKind: "radio", options: ["Maybe"] }).kind, "ask");
  assert.equal(findSavedAnswer(bank, { question: "Favourite colour?",
    fieldKind: "text" }).kind, "ask");
});

test("scopeForQuestion", () => {
  assert.equal(scopeForQuestion("Why do you want to join us?"), "NEVER_REUSE");
  assert.equal(scopeForQuestion("Do you require sponsorship?"), "PER_COUNTRY");
  assert.equal(scopeForQuestion("Expected CTC?"), "PER_COMPANY");
  assert.equal(scopeForQuestion("Willing to relocate?"), "GLOBAL");
});
