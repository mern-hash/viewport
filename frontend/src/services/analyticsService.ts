import { api } from './api'

interface VideoEvent {
  event_type: string
  playhead_seconds: number
  milestone?: number
}

interface DocEvent {
  event_type: string
  page_number?: number
  scroll_depth?: number
  milestone?: number
}

class AnalyticsService {
  private eventQueue: Array<{ sessionId: string; event: VideoEvent | DocEvent }> = []
  private flushInterval: number | null = null

  constructor() {
    // Flush events every 5 seconds
    this.flushInterval = window.setInterval(() => {
      this.flushEvents()
    }, 5000)
  }

  private async flushEvents() {
    if (this.eventQueue.length === 0) return

    const events = [...this.eventQueue]
    this.eventQueue = []

    try {
      await api.post('/analytics/events', { events })
    } catch (error) {
      console.error('Failed to send analytics events:', error)
      // Re-queue events on failure (simple retry)
      this.eventQueue.unshift(...events)
    }
  }

  trackVideoEvent(sessionId: string, event: VideoEvent) {
    this.eventQueue.push({ sessionId, event })
  }

  trackDocEvent(sessionId: string, event: DocEvent) {
    this.eventQueue.push({ sessionId, event })
  }

  // Force flush remaining events
  async flush() {
    await this.flushEvents()
  }
}

export const analyticsService = new AnalyticsService()
