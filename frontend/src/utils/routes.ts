/**
 * Dedicated Crew Route Detection
 * Conforms to Master Implementation Plan Section 11.2 and Rule 5.
 * Supported entry points:
 *   - Hash: #crew, #/crew, #crew-login, #crew-dashboard
 *   - Path: /crew, /crew/login, /crew/dashboard, or any sub-path ending in /crew
 *   - Query: ?portal=crew, ?role=crew, ?crew=true, ?crew
 */
export const isCrewRoute = (): boolean => {
  if (typeof window === "undefined") return false
  const hash = (window.location.hash || "").toLowerCase()
  const path = (window.location.pathname || "").toLowerCase()
  const search = (window.location.search || "").toLowerCase()

  return (
    hash.includes("crew") ||
    path.endsWith("/crew") ||
    path.endsWith("/crew/") ||
    path.includes("/crew/") ||
    search.includes("portal=crew") ||
    search.includes("role=crew") ||
    search.includes("crew=true") ||
    search === "?crew" ||
    search.startsWith("?crew&") ||
    search.includes("&crew")
  )
}
