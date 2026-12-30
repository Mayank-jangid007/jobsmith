import Link from "next/link"
import { JobCredits } from "./credits"
import { currentJobs } from "../lib/paid/server"
import { dateLabel, sourceNames } from "./jobs/data"
import { checkoutMode } from "../lib/paid/readiness"

export default async function Home() {
  const mode = checkoutMode()
  const demo = mode === "demo"
  const priceNote = demo ? "Demo payment (test mode) · ₹0 charged"
    : mode === "razorpay" ? "30 days, no automatic renewal" : "Checkout unavailable"
  const plans = [
    { name: "Free", price: "₹0", note: "forever", cta: "Browse jobs", href: "/jobs",
      features: ["Matched fresher & junior jobs", "Matched and missing skills", "Official apply links", "Save, skip and applied tracker", "Daily email digest"] },
    { name: "Paid", price: "₹299", note: "/month · " + priceNote, cta: demo ? "Demo payment (test mode)" : "View Paid in dashboard", href: "/dashboard",
      features: ["Everything in Free", "Up to 10 approved applications a day", "Auto-apply with your uploaded resume", "Official company forms only", "Pauses for unknown questions, CAPTCHA, OTP or login", "Proof in your tracker"] },
  ]

  const faqs = [
    ["Do I need to log in to browse jobs?", "No. Search, filters, job details and official apply links are open. Login is needed only to save your profile to an account or use the Paid agent."],
    ["Where do the jobs come from?", "Official company boards on Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee, with Headcount Labs as an additional approved source through the daily refresh."],
    ["Will Jobsmith ask for my Naukri or LinkedIn password?", "Never. Paid applies only on official company forms. If a form needs login, OTP, CAPTCHA or an answer we do not have, the agent pauses and asks you."],
    ["How is my match score calculated?", "It is the share of skills detected in the job posting that also appear in your corrected profile. Every score shows matched and missing skills; it is not a hiring probability."],
    ["What happens to my resume?", "The uploaded file is read to extract text. When you save your profile to an account, the file is stored privately so Paid can upload it to approved forms. See the privacy policy for details."],
    ["What comes with Free?", "For ₹0 you get resume-matched jobs, an application tracker and a daily email digest."],
    ["How does Paid work?", "Paid costs ₹299/month. " + priceNote + ". " + (demo ? "Only checkout is simulated. Approved applications go to real employers. " : "") + "Approve up to 10 applications per day. The agent uses your uploaded resume on official company forms, pauses for missing answers, CAPTCHA, OTP or login, and records proof in your tracker."],
  ]

  const current = await currentJobs()
  const jobs = current.jobs
  const { summary } = current
  const sources = [...new Set(jobs.map(job => sourceNames[job.source]))]
  const featured = jobs[0]
  return (
    <main>
      <section className="hero-glow">
        <div className="wrap grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.05fr_.95fr]">
          <div className="reveal">
            <p className="label mb-6 flex items-center gap-3"><span className="h-px w-8 bg-emerald-400" />For fresher &amp; junior developers — India, remote &amp; foreign</p>
            <h1 className="text-[clamp(3rem,7vw,5.8rem)] leading-[.98] font-semibold tracking-[-0.07em]">
              Your resume, once.<br /><span className="text-neutral-500">Jobs, every day, automatically.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-neutral-400">
              Upload your resume, correct what Jobsmith reads, and see real openings from official company boards scored against your skills — with the reason for every match.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/profile" className="primary px-6 py-3.5 text-base">Upload resume →</Link>
              <Link href="/jobs" className="secondary px-6 py-3.5 text-base">Browse jobs, no login</Link>
            </div>
            <p className="mt-5 text-sm text-neutral-500">No portal passwords · No invented answers · Official forms only</p>
          </div>

          <section className="product-card reveal" aria-label="Current job preview">
            <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4">
              <span className="label">Current listings</span>
              <span className="flex items-center gap-2 text-xs text-emerald-300"><span className="size-2 animate-pulse rounded-full bg-emerald-400" />{jobs.length} jobs</span>
            </div>
            {featured ? <>
              <div className="px-6 py-6">
                <p className="text-sm text-neutral-400">{featured.company} · {featured.location}</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">{featured.title}</h2>
                <div className="mt-5 flex flex-wrap gap-2">
                  {featured.skills.map(skill => <span key={skill} className="skill-chip">{skill}</span>)}
                </div>
                <JobCredits job={featured} />
                <div className="mt-7 grid grid-cols-3 gap-3 text-center">
                  {[[summary.total, "jobs"], [summary.boards, "boards"], [summary.sources, "sources"]].map(([count, label]) => (
                    <div key={label} className="rounded-xl bg-neutral-900 px-2 py-4">
                      <strong className="block text-2xl">{count}</strong><span className="text-xs text-neutral-500">{label}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-neutral-500">Refreshed {current.refreshedAt ? dateLabel(current.refreshedAt) : "recently"} · {summary.india} India · {summary.remote} remote · {summary.foreign} foreign</p>
              </div>
              <div className="border-t border-neutral-800 px-6 py-4">
                {jobs.slice(1, 3).map(job => (
                  <a key={job.id} href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="flex justify-between gap-4 py-2 text-sm hover:text-emerald-300">
                    <span>{job.company} — {job.title}</span><span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </> : <p className="px-6 py-10 text-neutral-400">Verified listings are unavailable until the next board refresh.</p>}
          </section>
        </div>
      </section>

      <section className="overflow-hidden border-y border-neutral-800 py-5" aria-label="Job sources">
        <div className="marquee text-sm text-neutral-500">
          {[...sources, "Greenhouse", "Lever", "Ashby", "Workable", "SmartRecruiters", "Recruitee", "Headcount Labs",
            ...sources, "Greenhouse", "Lever", "Ashby", "Workable", "SmartRecruiters", "Recruitee", "Headcount Labs"]
            .map((source, index) => <span key={`${source}-${index}`}>{source}<i>✦</i></span>)}
        </div>
      </section>

      <section id="how" className="wrap py-20">
        <p className="label">How it works</p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight">Three steps. No job-portal maze.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            ["01", "Upload or type skills", "PDF, DOCX, TXT or manual skills. You see and correct every parsed field."],
            ["02", "See explained matches", "Each current job is re-scored with matched skills, missing skills and its official link."],
            ["03", "Apply with control", "Apply yourself free. The Paid agent will ask before applying and pause when it needs your help."],
          ].map(([number, title, detail]) => (
            <article key={number} className="feature-card">
              <span className="font-mono text-sm text-emerald-300">{number}</span>
              <h3 className="mt-8 text-xl font-semibold">{title}</h3>
              <p className="mt-3 leading-7 text-neutral-400">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap pb-20">
        <div className="grid gap-4 md:grid-cols-3">
          <article className="feature-card md:col-span-2">
            <p className="label">Why Jobsmith</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight">Built for the first job, not every job.</h2>
            <p className="mt-4 max-w-2xl leading-7 text-neutral-400">Senior roles are filtered out where the posting makes experience clear. Counts are shown at every filtering step, and uncertain postings tell you to check the official description.</p>
          </article>
          <article className="feature-card">
            <strong className="text-4xl">{summary.total.toLocaleString("en-IN")}</strong>
            <p className="mt-2 text-neutral-400">distinct junior listings currently stored from official boards and approved feeds — {summary.india} in India, {summary.remote} remote and {summary.foreign} foreign.</p>
          </article>
          <article className="feature-card"><h3 className="font-semibold">Stop-and-ask agent</h3><p className="mt-2 leading-6 text-neutral-400">Unknown question, CAPTCHA, OTP or login wall means pause — never guess.</p></article>
          <article className="feature-card"><h3 className="font-semibold">Proof, not promises</h3><p className="mt-2 leading-6 text-neutral-400">Tracker states and application outcomes stay visible instead of disappearing into a portal.</p></article>
          <article className="feature-card"><h3 className="font-semibold">Your data stays yours</h3><p className="mt-2 leading-6 text-neutral-400">No Naukri, LinkedIn or Internshala passwords. Account-saved resumes are stored privately for applications you approve.</p></article>
        </div>
      </section>

      <section id="plans" className="border-y border-neutral-800 py-20">
        <div className="wrap">
          <p className="label">Plans</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight">Start free. Upgrade when applying becomes the bottleneck.</h2>
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            {plans.map(plan => (
              <article key={plan.name} className={`feature-card ${plan.name === "Paid" ? "border-emerald-400/60 bg-emerald-400/[0.04]" : ""}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-semibold">{plan.name}</h3>

                </div>
                <p className="mt-6"><strong className="text-4xl tracking-tight">{plan.price}</strong> <span className="text-sm text-neutral-500">{plan.note}</span></p>
                <ul className="mt-6 grid gap-3 text-sm leading-6 text-neutral-300">
                  {plan.features.map(feature => <li key={feature}>✓&nbsp; {feature}</li>)}
                </ul>
                <Link href={plan.href} className={`${plan.name === "Paid" ? "primary" : "secondary"} mt-8 w-full py-3`}>{plan.cta}</Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap grid gap-10 py-20 lg:grid-cols-[.8fr_1.2fr]">
        <div><p className="label">FAQ</p><h2 className="mt-3 text-4xl font-semibold tracking-tight">Straight answers.</h2></div>
        <div className="divide-y divide-neutral-800 border-y border-neutral-800">
          {faqs.map(([question, answer]) => (
            <details key={question} className="group py-5">
              <summary className="cursor-pointer list-none font-medium marker:hidden">{question}<span className="float-right text-neutral-500 group-open:rotate-45">+</span></summary>
              <p className="mt-3 max-w-2xl leading-7 text-neutral-400">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap pb-24">
        <div className="rounded-3xl border border-neutral-800 bg-neutral-950 px-6 py-14 text-center sm:px-12">
          <h2 className="text-4xl font-semibold tracking-tight">Your next application should start with a match you understand.</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/profile" className="primary px-6 py-3.5">Build my profile</Link>
            <Link href="/jobs" className="secondary px-6 py-3.5">See {jobs.length} current jobs</Link>
          </div>
        </div>
      </section>
    </main>
  )
}
