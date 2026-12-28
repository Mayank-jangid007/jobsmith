import type { Listing } from "@jobsmith/core"
export function digestHtml(name: string, jobs: { job: Listing; score: number; matchedSkills: string[] }[]) {
  const rows = jobs.map(({ job, score, matchedSkills }) =>
    `<li><a href="${job.applyUrl}">${job.title}</a> — ${job.company}, ${job.location} · ${score}% match (${matchedSkills.join(", ") || "profile match"})</li>`).join("")
  return `<p>Hi ${name || "there"},</p><p>Your new Jobsmith matches:</p><ul>${rows}</ul><p><a href="https://jobsmith-roan.vercel.app/jobs">See all jobs</a></p>`
}
export async function sendBrevoDigest(input: { to: string; name: string; html: string }) {
  const key = process.env.BREVO_API_KEY, from = process.env.DIGEST_FROM_EMAIL
  if (!key || !from) throw new Error("Brevo digest provider is not configured")
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "content-type": "application/json", "api-key": key },
    body: JSON.stringify({ sender: { email: from, name: process.env.DIGEST_FROM_NAME || "Jobsmith" }, to: [{ email: input.to, name: input.name }], subject: "Your new Jobsmith job matches", htmlContent: input.html }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(`Brevo HTTP ${response.status}`)
  return response.json().catch(() => ({}))
}
