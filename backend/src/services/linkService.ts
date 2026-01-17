export const linkService = {
  generateSlug(): string {
    // Generate a random slug using timestamp + random string
    const timestamp = Date.now().toString(36)
    const random = Math.random().toString(36).substring(2, 8)
    return `${timestamp}-${random}`
  },

  validateSlug(slug: string): boolean {
    // Basic validation: alphanumeric, hyphens, underscores, 3-50 chars
    return /^[a-zA-Z0-9_-]{3,50}$/.test(slug)
  },
}
