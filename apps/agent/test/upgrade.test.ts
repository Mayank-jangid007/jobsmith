import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalKey } from "../src/resolve/rules.ts";
import { resolveField } from "../src/resolve/resolve.ts";
import { verifyAiDecision, confirmSubmitted } from "../src/ai/schema.ts";
import { canTransition, isSubmitRequest, StepBudget } from "../src/state/jobState.ts";
import { formatDate } from "../src/adapters/date.ts";
import { getAdapter } from "../src/adapters/index.ts";
import type { FieldDescriptor } from "../src/scan/types.ts";

const field = (label: string, kind: FieldDescriptor["kind"] = "text",
  required = true): FieldDescriptor => ({ id: label, label, kind, required,
  frameUrl: "about:blank", locatorHint: "", visible: true, step: 0 });

test("canonical rules anchored", () => {
  assert.equal(canonicalKey("First Name *"), "first_name");
  assert.equal(canonicalKey("Company Name"), null);
  assert.equal(canonicalKey("Email Address"), "email");
  assert.equal(canonicalKey("Expected CTC"), "expected_ctc");
});

test("resolve ladder: profile -> bank -> needs_input", () => {
  const profile = { email: "a@b.com" };
  assert.equal(resolveField(field("Email", "email"), profile, []).kind, "hit");
  const bank = [{ questionNorm: "willing to relocate", fieldKind: "radio",
    answer: "Yes", scope: "GLOBAL" as const }];
  assert.equal(resolveField({ ...field("Willing to relocate?", "radio"),
    options: ["Yes", "No"] }, profile, bank).kind, "hit");
  assert.equal(resolveField(field("Favourite colour?"), profile, []).kind, "needs_input");
  assert.equal(resolveField(field("Optional note", "text", false), profile, []).kind, "skip");
});

test("AI evidence quote must exist in facts", () => {
  const facts = "location: Gurgaon; skills: React";
  assert.equal(verifyAiDecision({ decision: "answer", text: "Gurgaon",
    evidence: { profileKey: "location", quote: "location: Gurgaon" } }, facts).ok, true);
  assert.equal(verifyAiDecision({ decision: "answer", text: "Delhi",
    evidence: { profileKey: "location", quote: "location: Delhi" } }, facts).ok, false);
  assert.equal(verifyAiDecision({ decision: "answer", optionIndex: 5,
    evidence: { profileKey: "x", quote: "skills: React" } }, facts, ["Yes"]).ok, false);
  assert.equal(confirmSubmitted("Thanks. Application submitted.", "Application submitted"), true);
  assert.equal(confirmSubmitted("Thanks.", "Application submitted"), false);
});

test("states, dry-run guard, budget, date, registry", () => {
  assert.equal(canTransition("queued", "running"), true);
  assert.equal(canTransition("submitted", "running"), false);
  assert.equal(isSubmitRequest("POST", "https://x.com/apply"), true);
  assert.equal(isSubmitRequest("GET", "https://x.com/apply"), false);
  const b = new StepBudget(2, 2);
  assert.equal(b.attempt("f"), true);
  assert.equal(b.attempt("f"), true);
  assert.equal(b.attempt("f"), false);
  assert.equal(formatDate("2005-08-07", "DD/MM/YYYY"), "07/08/2005");
  assert.ok(getAdapter("combobox").kinds.includes("combobox"));
  assert.equal(getAdapter("unknown").kinds[0], "unknown");
});

test("widget zoo + dry-run with real browser", async (t) => {
  let chromium;
  try { ({ chromium } = await import("playwright")); }
  catch { return t.skip("playwright unavailable"); }
  let browser;
  try { browser = await chromium.launch({
    executablePath: process.env.TEST_CHROMIUM_EXECUTABLE || undefined }); }
  catch (error) {
    if (process.env.GITHUB_ACTIONS === "true" || process.env.REQUIRE_PLAYWRIGHT === "true") throw error;
    return t.skip("chromium not installed");
  }
  const { scanPage } = await import("../src/scan/scan.ts");
  const { installDryRunGuard } = await import("../src/state/jobState.ts");
  const page = await browser.newPage();
  const blocked = await installDryRunGuard(page as never);
  const html = readFileSync(new URL("./widget-zoo.html", import.meta.url), "utf8");
  await page.setContent(html);
  const fields = await scanPage(page, 0);
  const labels = fields.map(f => f.label);
  assert.ok(labels.some(l => /Full Name/.test(l)), labels.join("|"));
  assert.ok(!labels.some(l => l === "website"), "honeypot skipped");
  const name = fields.find(f => /Full Name/.test(f.label))!;
  assert.equal((await getAdapter("text").fill(page, page.locator("#name"), name, "Mayank Jangid")).ok, true);
  const city = fields.find(f => f.label === "City")!;
  assert.equal((await getAdapter("select").fill(page, page.locator("#city"), city, "Gurgaon")).ok, true);
  const skill = fields.find(f => /Primary Skill/.test(f.label))!;
  assert.equal((await getAdapter("combobox").fill(page, page.locator("#skill"), skill, "React")).ok, true);
  const consent = fields.find(f => /privacy/.test(f.label))!;
  assert.equal((await getAdapter("checkbox").fill(page, page.locator("#consent"), consent, "yes")).ok, true);
  await page.selectOption("#auth", "No");
  const fields2 = await scanPage(page, 0);
  assert.ok(fields2.some(f => f.label === "Explain"), "conditional field detected");
  await page.click("#submit");
  await page.waitForTimeout(300);
  assert.ok(blocked.length >= 1, `blocked: ${blocked.join(",")}`);
  await browser.close();
});
