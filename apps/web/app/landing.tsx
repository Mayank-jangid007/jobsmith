"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"

export type LandingJob = { company: string; title: string; location: string; skills: readonly string[]; applyUrl: string }
export type LandingProps = {
  jobs: LandingJob[]
  total: number; india: number; remote: number; foreign: number; boards: number; sources: number
  refreshed: string | null
  companies: string[]
  sourceNames: string[]
  signedIn: boolean
  plans: { name: string; price: string; note: string; cta: string; href: string; features: string[] }[]
  faqs: [string, string][]
}

const FEATURES = [
  { id: "matched", title: "Matched jobs", detail: "Real fresher and junior openings from official company boards, scored against your resume skills — matched and missing skills shown for every job." },
  { id: "auto", title: "Auto-apply", detail: "Approve the jobs you like. The Paid agent fills the official company form with your uploaded resume and records proof in your tracker." },
  { id: "ask", title: "Stop-and-ask", detail: "Unknown question, CAPTCHA, OTP or login wall — the agent pauses and asks you. It never guesses an answer and never needs your portal password." },
  { id: "digest", title: "Daily digest", detail: "New matches arrive by email every day, and jobs first seen today carry a New tag so you can spot fresh openings at a glance." },
]

const STEPS = [
  { n: "01", title: "Upload your resume once", detail: "PDF, DOCX or TXT — or type your skills. You see and correct every field Jobsmith reads." },
  { n: "02", title: "See explained matches", detail: "Each current job is re-scored with matched skills, missing skills and its official apply link. No login needed to browse." },
  { n: "03", title: "Approve, then relax", detail: "Apply yourself free, or let the Paid agent apply on official forms — up to 10 approved applications a day." },
  { n: "04", title: "Track every outcome", detail: "Saved, applied, paused for your answer, submitted with proof — everything stays visible in one tracker." },
]

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase()
}

function Rails({ companies, side }: { companies: string[]; side: "left" | "right" }) {
  const tiles = companies.length ? companies : ["Jobsmith"]
  const list = [...tiles, ...tiles]
  return (
    <div className={`rail rail-${side}`} aria-hidden="true">
      <div className="rail-track">
        {list.map((c, i) => i % 3 === 2
          ? <div key={i} className="rail-tile rail-dots" />
          : <div key={i} className="rail-tile"><span>{initials(c)}</span><small>{c}</small></div>)}
      </div>
    </div>
  )
}

function Phone({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="phone" role="img" aria-label={label}>
      <div className="phone-notch" />
      <div className="phone-screen">{children}</div>
    </div>
  )
}

function JobCard({ job }: { job?: LandingJob }) {
  if (!job) return <p className="phone-empty">Verified listings return after the next board refresh.</p>
  return (
    <div className="phone-job">
      <p className="phone-company">{job.company} · {job.location}</p>
      <h4>{job.title}</h4>
      <div className="phone-chips">{job.skills.slice(0, 4).map(s => <span key={s}>{s}</span>)}</div>
      <a href={job.applyUrl} target="_blank" rel="noopener noreferrer">Official apply link ↗</a>
    </div>
  )
}

export function Landing(p: LandingProps) {
  const [feature, setFeature] = useState(0)
  const [paused, setPaused] = useState(false)
  const [compare, setCompare] = useState<"portals" | "jobsmith">("portals")
  const [step, setStep] = useState(0)
  const stepRefs = useRef<(HTMLElement | null)[]>([])

  useEffect(() => {
    if (paused) return
    const t = setInterval(() => setFeature(f => (f + 1) % FEATURES.length), 5000)
    return () => clearInterval(t)
  }, [paused, feature])

  useEffect(() => {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.step)) })
    }, { rootMargin: "-45% 0px -45% 0px" })
    stepRefs.current.forEach(el => el && io.observe(el))
    return () => io.disconnect()
  }, [])

  const featured = p.jobs[0]
  const phoneBody = [
    <><p className="phone-msg">New matches for your skills</p><JobCard job={featured} />{p.jobs[1] && <JobCard job={p.jobs[1]} />}</>,
    <><p className="phone-msg">You approved 1 application</p><JobCard job={featured} /><p className="phone-status ok">✓ Agent is filling the official form</p></>,
    <><p className="phone-msg">Agent paused — needs your answer</p><div className="phone-job"><h4>“Are you willing to relocate?”</h4><p className="phone-company">Your answer is saved for future forms.</p></div></>,
    <><p className="phone-msg">Daily digest · {p.total} current jobs</p><JobCard job={p.jobs[2] ?? featured} /><p className="phone-status ok">✓ {p.india} India · {p.remote} remote · {p.foreign} foreign</p></>,
  ][feature]

  const stepBody = [
    <><p className="phone-msg">Resume uploaded</p><div className="phone-job"><h4>Skills read from your resume</h4><div className="phone-chips">{(featured?.skills ?? ["React", "TypeScript"]).slice(0, 4).map(s => <span key={s}>{s}</span>)}</div><p className="phone-company">Correct anything before saving.</p></div></>,
    <><p className="phone-msg">Matched for you</p><JobCard job={featured} /></>,
    <><p className="phone-msg">Approve and queue</p><JobCard job={p.jobs[1] ?? featured} /><p className="phone-status ok">✓ Nothing is submitted without your approval</p></>,
    <><p className="phone-msg">Your tracker</p><div className="phone-job"><h4>Application submitted</h4><p className="phone-company">Confirmation proof saved with the job.</p></div><p className="phone-status ok">✓ Submitted · proof recorded</p></>,
  ][step]

  return (
    <main className="landing">
      <header className="landing-nav">
        <Link href="/" className="landing-logo">
          <svg width="26" height="26" viewBox="0 0 30 30" fill="currentColor" aria-hidden="true"><path d="M1 9 15 2l14 7-14 7zM1 15l3.5-1.75L15 18.5l10.5-5.25L29 15l-14 7zM1 21l3.5-1.75L15 24.5l10.5-5.25L29 21l-14 7z" /></svg>
          jobsmith
        </Link>
        <nav aria-label="Landing">
          <a href="#features">Features</a><a href="#how">How it works</a><a href="#plans">Plans</a><a href="#faq">FAQ</a>
        </nav>
        <div className="landing-nav-cta">
          {p.signedIn ? <Link href="/dashboard">Dashboard</Link> : <Link href="/login">Log in</Link>}
          <Link href="/jobs" className="btn-dark">Browse jobs</Link>
        </div>
      </header>

      <section className="hero">
        <Rails companies={p.companies} side="left" />
        <Rails companies={[...p.companies].reverse()} side="right" />
        <div className="hero-inner">
          <p className="eyebrow">For fresher &amp; junior developers — India, remote &amp; foreign</p>
          <h1>Your resume, once.<br />Jobs, every day.</h1>
          <p className="hero-sub">Upload your resume and see real openings from official company boards, scored against your skills — with the reason for every match. Approve a job and the Paid agent applies for you.</p>
          <Link href="/jobs" className="hero-search"><span>What job are you looking for?</span><span className="btn-dark">Search jobs</span></Link>
          <div className="hero-ctas">
            <Link href={p.signedIn ? "/profile" : "/signup?next=/profile"} className="btn-dark big">Upload resume →</Link>
            <Link href="/jobs" className="btn-light big">Browse {p.total} jobs, no login</Link>
          </div>
          <p className="hero-note">No portal passwords · No invented answers · Official forms only{p.refreshed ? ` · Refreshed ${p.refreshed}` : ""}</p>
          <dl className="hero-stats">
            {[[p.total, "current jobs"], [p.india, "in India"], [p.remote, "remote"], [p.foreign, "foreign"], [p.boards, "boards"], [p.sources, "sources"]].map(([n, l]) => (
              <div key={l as string}><dt>{n}</dt><dd>{l}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section id="features" className="section" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <p className="eyebrow">What Jobsmith does</p>
        <h2>One place for the whole hunt.</h2>
        <div className="feature-grid">
          <div className="feature-tabs" role="tablist" aria-label="Features">
            {FEATURES.map((f, i) => (
              <button key={f.id} role="tab" aria-selected={feature === i} className={feature === i ? "active" : ""}
                onClick={() => setFeature(i)} onFocus={() => { setFeature(i); setPaused(true) }} onBlur={() => setPaused(false)}>
                <span>{f.title}</span>
                {feature === i && <><p>{f.detail}</p><i key={feature} className={paused ? "progress paused" : "progress"} /></>}
              </button>
            ))}
          </div>
          <div className="phone-wrap">
            <Phone label={`${FEATURES[feature]!.title} preview`}>{phoneBody}</Phone>
            {featured && <div className="float-card fc-a"><strong>{featured.company}</strong><span>{featured.title}</span></div>}
            <div className="float-card fc-b"><strong>Resume.pdf</strong><span>Saved to your account</span></div>
          </div>
        </div>
      </section>

      <section className="logo-strip" aria-label="Companies with current openings">
        <p>Companies with current openings on Jobsmith</p>
        <div className="logo-row">{p.companies.slice(0, 12).map(c => <span key={c}>{c}</span>)}</div>
        <p className="logo-sources">Sources: {p.sourceNames.join(" · ")}</p>
      </section>

      <section id="how" className="section">
        <p className="eyebrow">How it works</p>
        <h2>Four steps. No job-portal maze.</h2>
        <div className="how-grid">
          <div>
            {STEPS.map((s, i) => (
              <article key={s.n} data-step={i} ref={el => { stepRefs.current[i] = el }} className={step === i ? "how-step active" : "how-step"}>
                <span>{s.n}</span><h3>{s.title}</h3><p>{s.detail}</p>
              </article>
            ))}
          </div>
          <div className="phone-wrap sticky-phone"><Phone label={`Step ${step + 1}: ${STEPS[step]!.title}`}>{stepBody}</Phone></div>
        </div>
      </section>

      <section className="section compare">
        <p className="eyebrow">Why portals feel broken</p>
        <h2>The same job, shown to everyone.</h2>
        <div className="segmented" role="group" aria-label="Compare portals with Jobsmith">
          <button aria-pressed={compare === "portals"} className={compare === "portals" ? "active" : ""} onClick={() => setCompare("portals")}>Job portals</button>
          <button aria-pressed={compare === "jobsmith"} className={compare === "jobsmith" ? "active" : ""} onClick={() => setCompare("jobsmith")}>With Jobsmith</button>
        </div>
        {compare === "portals" ? (
          <div className="flow" key="portals">
            <div className="flow-node"><strong>Every portal</strong><span>Same listings, endless scrolling</span></div><i>→</i>
            <div className="flow-node"><strong>Apply blind</strong><span>No idea if your skills match</span></div><i>→</i>
            <div className="flow-node bad"><strong>“Unfortunately…”</strong><span>Or silence. No proof, no reason.</span></div>
          </div>
        ) : (
          <div className="flow" key="jobsmith">
            <div className="flow-node"><strong>You tell us once</strong><span>Resume, skills, preferences</span></div><i>→</i>
            <div className="flow-node dark"><strong>Jobsmith matches</strong><span>Official boards, explained scores</span></div><i>→</i>
            <div className="flow-node good"><strong>Approve &amp; track</strong><span>Agent applies, proof in tracker ✓</span></div>
          </div>
        )}
      </section>

      <section id="plans" className="section">
        <p className="eyebrow">Plans</p>
        <h2>Start free. Upgrade when applying is the bottleneck.</h2>
        <div className="plans">
          {p.plans.map(plan => (
            <article key={plan.name} className={plan.name === "Paid" ? "plan paid" : "plan"}>
              <h3>{plan.name}</h3>
              <p className="plan-price"><strong>{plan.price}</strong> <span>{plan.note}</span></p>
              <ul>{plan.features.map(f => <li key={f}>✓ {f}</li>)}</ul>
              <Link href={plan.href} className={plan.name === "Paid" ? "btn-dark big" : "btn-light big"}>{plan.cta}</Link>
            </article>
          ))}
        </div>
      </section>

      <section id="faq" className="section faq">
        <div><p className="eyebrow">FAQ</p><h2>Straight answers.</h2></div>
        <div className="faq-list">
          {p.faqs.map(([q, a]) => (
            <details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>
          ))}
        </div>
      </section>

      <section className="final-cta">
        <Rails companies={p.companies} side="left" />
        <Rails companies={[...p.companies].reverse()} side="right" />
        <div className="hero-inner">
          <h2>Your next job is already posted.</h2>
          <p className="hero-sub">{p.total} current openings from official boards. See which ones match your resume.</p>
          <div className="hero-ctas">
            <Link href={p.signedIn ? "/profile" : "/signup?next=/profile"} className="btn-dark big">Build my profile</Link>
            <Link href="/jobs" className="btn-light big">See current jobs</Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="footer-links">
          <div><strong>Product</strong><Link href="/jobs">Jobs</Link><Link href="/profile">Profile</Link><a href="#plans">Plans</a><Link href="/dashboard">Dashboard</Link></div>
          <div><strong>Company</strong><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/login">Log in</Link><Link href="/signup">Sign up</Link></div>
          <p>Jobsmith — official-board jobs for India&apos;s junior developers.<br />© 2026 Jobsmith</p>
        </div>
        <div className="giant" aria-hidden="true">jobsmith</div>
      </footer>
    </main>
  )
}
