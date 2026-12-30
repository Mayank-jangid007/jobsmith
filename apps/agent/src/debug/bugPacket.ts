import type { Locator, Page } from "playwright";
import type { FieldDescriptor } from "../scan/types.ts";

export type BugPacket = {
  runId: string; url: string; step: number; field: FieldDescriptor;
  reason: string; optionsSeen?: string[];
  screenshotPath?: string; fieldHtml: string; ariaSnapshot: string;
  lastActions: string[]; consoleErrors: string[]; tracePath?: string;
};

export async function makeBugPacket(page: Page, el: Locator | null,
  base: Omit<BugPacket, "url" | "fieldHtml" | "ariaSnapshot">): Promise<BugPacket> {
  const fieldHtml = el
    ? await el.evaluate((n: Element) => n.outerHTML.slice(0, 4000)).catch(() => "")
    : "";
  const ariaSnapshot = await page.locator("body").ariaSnapshot()
    .then(s => s.slice(0, 8000)).catch(() => "");
  return { ...base, url: page.url(), fieldHtml, ariaSnapshot };
}
