import type { Approval } from "../lib/paid/approval"

export function ApprovalNotice({ result }: { result: Approval | null }) {
  if (!result) return null
  if (result.kind === "error") return (
    <p role="alert" className="w-full text-sm text-red-300">
      {result.message} {result.profile && <a className="underline" href="/profile">Resume &amp; profile</a>}
    </p>
  )
  return <p role="status" className={result.kind === "queued" ? "w-full text-sm text-emerald-300" : "w-full text-sm text-amber-300"}>
    {result.message}
  </p>
}
