"use client"

export function LogoutButton() {
  return (
    <button className="text-neutral-400 hover:text-white" type="submit"
      onClick={() => {
        try {
          for (const key of Object.keys(localStorage)) if (key.startsWith("jobsmith.")) localStorage.removeItem(key)
          for (const key of Object.keys(sessionStorage)) if (key.startsWith("jobsmith.")) sessionStorage.removeItem(key)
        } catch { /* storage unavailable */ }
      }}>Log out</button>
  )
}
