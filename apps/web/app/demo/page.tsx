import { permanentRedirect } from "next/navigation"

export default function LegacyDashboard() {
  permanentRedirect("/jobs")
}
