/** Extracts a valid private feed token from its route segment. */
export function normalizeCalendarToken(routeToken: string): string | null {
  const token = routeToken.endsWith('.ics') ? routeToken.slice(0, -4) : routeToken
  return token.length > 0 && token.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(token)
    ? token
    : null
}
