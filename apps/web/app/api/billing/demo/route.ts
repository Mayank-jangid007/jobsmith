import { demoCheckout } from "../../../../lib/paid/demo"
import { activateDemo, currentUser } from "../../../../lib/paid/server"

export const runtime = "nodejs"

export function POST(request: Request) {
  return demoCheckout(request, { currentUser, activateDemo })
}
