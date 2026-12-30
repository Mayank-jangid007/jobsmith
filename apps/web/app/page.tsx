import { currentJobs } from "../lib/paid/server"
import { dateLabel, sourceNames } from "./jobs/data"
import { checkoutMode } from "../lib/paid/readiness"
import { getSessionSafe } from "../auth"
import { Landing } from "./landing"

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
  const faqs: [string, string][] = [
    ["Do I need to log in to browse jobs?", "No. Search, filters, job details and official apply links are open. Login is needed only to save your profile to an account or use the Paid agent."],
    ["Where do the jobs come from?", "Official company boards on Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee, with Headcount Labs as an additional approved source through the daily refresh."],
    ["Will Jobsmith ask for my Naukri or LinkedIn password?", "Never. Paid applies only on official company forms. If a form needs login, OTP, CAPTCHA or an answer we do not have, the agent pauses and asks you."],
    ["How is my match score calculated?", "It is the share of skills detected in the job posting that also appear in your corrected profile. Every score shows matched and missing skills; it is not a hiring probability."],
    ["What happens to my resume?", "The uploaded file is read to extract text. When you save your profile to an account, the file is stored privately so Paid can upload it to approved forms. See the privacy policy for details."],
    ["What comes with Free?", "For ₹0 you get resume-matched jobs, an application tracker and a daily email digest."],
    ["How does Paid work?", "Paid costs ₹299/month. " + priceNote + ". " + (demo ? "Only checkout is simulated. Approved applications go to real employers. " : "") + "Approve up to 10 applications per day. The agent uses your uploaded resume on official company forms, pauses for missing answers, CAPTCHA, OTP or login, and records proof in your tracker."],
  ]

  const [current, session] = await Promise.all([currentJobs(), getSessionSafe()])
  const { jobs, summary } = current
  return (
    <Landing
      jobs={jobs.slice(0, 3).map(j => ({ company: j.company, title: j.title, location: j.location, skills: j.skills, applyUrl: j.applyUrl }))}
      total={summary.total} india={summary.india} remote={summary.remote} foreign={summary.foreign}
      boards={summary.boards} sources={summary.sources}
      refreshed={current.refreshedAt ? dateLabel(current.refreshedAt) : null}
      companies={[...new Set(jobs.map(j => j.company))].slice(0, 14)}
      sourceNames={[...new Set(jobs.map(j => sourceNames[j.source]))]}
      signedIn={Boolean(session?.user)}
      plans={plans} faqs={faqs}
    />
  )
}
