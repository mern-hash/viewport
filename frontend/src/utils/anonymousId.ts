const ANONYMOUS_ID_KEY = 'viewpulse_anonymous_id'

export function getAnonymousId(): string {
  let anonymousId = localStorage.getItem(ANONYMOUS_ID_KEY)

  if (!anonymousId) {
    // Generate a new anonymous ID
    anonymousId = `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`
    localStorage.setItem(ANONYMOUS_ID_KEY, anonymousId)
  }

  return anonymousId
}

export function clearAnonymousId(): void {
  localStorage.removeItem(ANONYMOUS_ID_KEY)
}
