// Job states + idempotent fill + duplicate-submit guard + dry-run.
export type JobState =
  | "queued" | "running" | "needs_input" | "submitting" | "submitted"
  | "paused" | "not_submitted" | "unconfirmed" | "failed" | "closed"
  | "no_form" | "worker_disconnected";

const TRANSITIONS: Record<JobState, JobState[]> = {
  queued: ["running", "closed", "no_form", "failed"],
  running: ["needs_input", "submitting", "paused", "not_submitted", "failed",
    "closed", "worker_disconnected"],
  needs_input: ["running", "failed", "closed"],
  submitting: ["submitted", "unconfirmed", "failed"],
  submitted: [], paused: ["running", "failed"], not_submitted: ["queued"],
  unconfirmed: [], failed: ["queued"], closed: [], no_form: [],
  worker_disconnected: ["running", "unconfirmed"],
};
export const canTransition = (from: JobState, to: JobState) =>
  TRANSITIONS[from].includes(to);

export const alreadyFilled = (current: string | undefined, expected: string) =>
  !!current && current.trim().toLowerCase() === expected.trim().toLowerCase();

export const isSubmitRequest = (method: string, url: string) =>
  /^(POST|PUT|PATCH)$/i.test(method) && /apply|submit|application/i.test(url);

type RouteLike = {
  request: () => { method: () => string; url: () => string };
  abort: () => Promise<void>; continue: () => Promise<void>;
};
export async function installDryRunGuard(page: {
  route: (pattern: string, handler: (route: RouteLike) => Promise<void>) => Promise<void>;
}): Promise<string[]> {
  const blocked: string[] = [];
  await page.route("**/*", async route => {
    const req = route.request();
    if (isSubmitRequest(req.method(), req.url())) {
      blocked.push(`${req.method()} ${req.url()}`);
      await route.abort();
    } else await route.continue();
  });
  return blocked;
}

export class StepBudget {
  private actions = 0;
  private attempts = new Map<string, number>();
  private maxActions: number; private maxAttemptsPerField: number;
  constructor(maxActions = 150, maxAttemptsPerField = 2) {
    this.maxActions = maxActions; this.maxAttemptsPerField = maxAttemptsPerField; }
  act(): boolean { return ++this.actions <= this.maxActions; }
  attempt(fieldId: string): boolean {
    const n = (this.attempts.get(fieldId) ?? 0) + 1;
    this.attempts.set(fieldId, n);
    return n <= this.maxAttemptsPerField;
  }
}
