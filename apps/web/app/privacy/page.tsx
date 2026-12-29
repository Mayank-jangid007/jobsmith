export const metadata = { title: "Privacy Policy · Jobsmith" }
export default function Privacy() {
  return <main className="wrap max-w-3xl py-16">
    <p className="label">Privacy</p>
    <h1 className="mt-3 text-4xl font-semibold tracking-tight">Privacy Policy</h1>
    <p className="mt-3 text-sm text-neutral-500">Last updated 29 December 2026</p>
    <div className="mt-10 grid gap-8 leading-7 text-neutral-300">
      <section><h2 className="text-xl font-semibold text-white">What we collect</h2><p className="mt-2">Account details from email, Google or GitHub sign-in; profile details you review and save, such as skills, links, location, preferences and extracted resume text; and application tracker states you create. When you save your profile to an account, your resume file is stored privately in the database so Paid can upload it to forms you approve.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Why we use it</h2><p className="mt-2">Both Free and Paid use your profile to match jobs, maintain your tracker and prepare your daily digest. With your approval, the Paid agent will also send your uploaded resume to official company forms and save proof in your tracker. Demo payment (test mode) records test access without collecting payment details. Jobsmith never asks for or stores Naukri, LinkedIn, Internshala or other portal passwords.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Service providers</h2><p className="mt-2">Jobsmith uses Vercel for hosting, Neon for the database, Railway for the application worker, Razorpay for live checkout only, Google and GitHub for optional sign-in, official ATS boards and Headcount Labs for job listings. If Gemini resume parsing is enabled, extracted resume text may be sent to Google Gemini to identify profile fields; otherwise parsing runs with the built-in parser.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Sharing and sale</h2><p className="mt-2">We do not sell personal data. Profile information is sent to an employer only when you apply or approve an application that contains it.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Your choices</h2><p className="mt-2">You can correct profile fields before saving, browse jobs without an account, and request access or deletion of your account data by emailing <a className="underline" href="mailto:mayankjangid0007@gmail.com">mayankjangid0007@gmail.com</a>.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Security and retention</h2><p className="mt-2">Passwords for email accounts are stored only as bcrypt hashes. Data is kept while your account is active or as needed to provide the service and meet legal obligations.</p></section>
    </div>
  </main>
}
