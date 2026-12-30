import type { CompanySlug } from "@jobsmith/core"

// Curated subset using the 646-board research method. Add an entry only
// after finding an India opening on the company's public board.
export const boards: readonly CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
  { source: "greenhouse", slug: "doordashindia", company: "DoorDash India" },
  { source: "greenhouse", slug: "nice", company: "NICE" },
  { source: "lever", slug: "hevodata", company: "Hevo Data" },
  { source: "lever", slug: "zimperium", company: "Zimperium" },
  { source: "smartrecruiters", slug: "blueoptima", company: "BlueOptima" },
  { source: "greenhouse", slug: "tailscale", company: "Tailscale" },
  { source: "greenhouse", slug: "oddball", company: "Oddball" },
  { source: "greenhouse", slug: "scopely", company: "Scopely" },
]
