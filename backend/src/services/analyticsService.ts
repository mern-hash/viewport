import { db } from './database.js'
import { sessionService } from './sessionService.js'

interface AnalyticsEvent {
  sessionId: string
  event: {
    event_type: string
    playhead_seconds?: number
    page_number?: number
    scroll_depth?: number
    milestone?: number
  }
}

export const analyticsService = {
  async processEvents(events: AnalyticsEvent[]) {
    for (const { sessionId, event } of events) {
      const session = await sessionService.getSession(sessionId)
      if (!session) {
        console.warn(`Session ${sessionId} not found`)
        continue
      }

      // Update session progress
      if (event.playhead_seconds !== undefined) {
        const duration = session.total_watch_seconds || 0
        const progress = event.playhead_seconds // Simplified - would need content duration for percentage
        await sessionService.updateSession(sessionId, {
          last_playhead_seconds: event.playhead_seconds,
          total_watch_seconds: Math.max(duration, event.playhead_seconds),
          max_progress_percent: progress, // This should be calculated based on content duration
        })
      }

      // Store video events
      if (event.playhead_seconds !== undefined) {
        await db.query(
          'INSERT INTO video_events (session_id, event_type, playhead_seconds) VALUES ($1, $2, $3)',
          [sessionId, event.event_type, event.playhead_seconds]
        )
      }

      // Store document events
      if (event.page_number !== undefined || event.scroll_depth !== undefined) {
        await db.query(
          'INSERT INTO doc_events (session_id, event_type, page_number, scroll_depth) VALUES ($1, $2, $3, $4)',
          [sessionId, event.event_type, event.page_number || null, event.scroll_depth || null]
        )

        // Update session progress for documents
        if (event.page_number !== undefined || event.scroll_depth !== undefined) {
          const updateData: any = {}
          
          if (event.page_number !== undefined) {
            updateData.last_playhead_seconds = event.page_number
          }
          
          if (event.scroll_depth !== undefined) {
            // scroll_depth represents the overall progress percentage
            updateData.max_progress_percent = Math.max(
              session.max_progress_percent || 0,
              event.scroll_depth
            )
          }
          
          // Track time spent (increment by 5 seconds per event batch)
          updateData.total_watch_seconds = (session.total_watch_seconds || 0) + 5
          
          await sessionService.updateSession(sessionId, updateData)
        }
      }

      // Trigger notifications for milestones
      if (event.milestone && [25, 50, 90, 100].includes(event.milestone)) {
        // This will be handled by notification service
        const { notificationService } = await import('./notificationService.js')
        await notificationService.createNotification({
          content_id: session.content_id,
          event_type: `milestone_${event.milestone}`,
          viewer_id: session.viewer_id,
          anonymous_id: session.anonymous_id,
        })
      }
    }
  },

  async getContentAnalytics(contentId: string, ownerId: string) {
    // Verify ownership and get content type
    const contentResult = await db.query(
      'SELECT c.id, c.owner_id, c.type, c.title, a.pages, a.duration FROM content c LEFT JOIN assets a ON a.content_id = c.id WHERE c.id = $1',
      [contentId]
    )

    if (contentResult.rows.length === 0 || contentResult.rows[0].owner_id !== ownerId) {
      throw new Error('Content not found or access denied')
    }
    
    const content = contentResult.rows[0]

    // Get engagement aggregates
    const aggregatesResult = await db.query(
      'SELECT * FROM engagement_aggregates WHERE content_id = $1',
      [contentId]
    )

    // Get unique visitors breakdown
    const uniqueVisitorsResult = await db.query(
      `SELECT 
        COUNT(DISTINCT viewer_id) FILTER (WHERE viewer_id IS NOT NULL) as unique_authenticated_users,
        COUNT(DISTINCT anonymous_id) FILTER (WHERE anonymous_id IS NOT NULL) as unique_anonymous_visitors,
        COUNT(DISTINCT COALESCE(viewer_id::text, anonymous_id)) as total_unique_visitors
      FROM viewer_sessions
      WHERE content_id = $1`,
      [contentId]
    )

    // Get viewer sessions with user details
    const sessionsResult = await db.query(
      `SELECT 
        vs.*,
        u.email as viewer_email
      FROM viewer_sessions vs
      LEFT JOIN auth.users u ON u.id = vs.viewer_id
      WHERE vs.content_id = $1
      ORDER BY vs.started_at DESC`,
      [contentId]
    )

    const sessions = sessionsResult.rows
    const sessionIds = sessions.map((s: any) => s.id)

    // Get unique users list with their visit counts
    const uniqueUsersResult = await db.query(
      `SELECT 
        vs.viewer_id,
        vs.anonymous_id,
        u.email,
        COUNT(*) as visit_count,
        MAX(vs.started_at) as last_visit,
        MIN(vs.started_at) as first_visit,
        SUM(vs.total_watch_seconds) as total_time_spent,
        MAX(vs.max_progress_percent) as max_progress
      FROM viewer_sessions vs
      LEFT JOIN auth.users u ON u.id = vs.viewer_id
      WHERE vs.content_id = $1
      GROUP BY vs.viewer_id, vs.anonymous_id, u.email
      ORDER BY visit_count DESC, last_visit DESC`,
      [contentId]
    )

    // Get video events for drop-off analysis
    let videoEvents: any[] = []
    if (sessionIds.length > 0) {
      const videoEventsResult = await db.query(
        `SELECT * FROM video_events WHERE session_id = ANY($1::uuid[]) ORDER BY timestamp ASC`,
        [sessionIds]
      )
      videoEvents = videoEventsResult.rows
    }

    // Get document events
    let docEvents: any[] = []
    if (sessionIds.length > 0) {
      const docEventsResult = await db.query(
        `SELECT * FROM doc_events WHERE session_id = ANY($1::uuid[]) ORDER BY timestamp ASC`,
        [sessionIds]
      )
      docEvents = docEventsResult.rows
    }

    const uniqueVisitors = uniqueVisitorsResult.rows[0] || {
      unique_authenticated_users: 0,
      unique_anonymous_visitors: 0,
      total_unique_visitors: 0,
    }

    return {
      content: {
        id: content.id,
        type: content.type,
        title: content.title,
        pages: content.pages,
        duration: content.duration,
      },
      aggregates: aggregatesResult.rows[0] || {
        unique_viewers: 0,
        total_plays: 0,
        avg_watch_time: 0,
        completion_rate: 0,
      },
      uniqueVisitors: {
        authenticated: Number(uniqueVisitors.unique_authenticated_users) || 0,
        anonymous: Number(uniqueVisitors.unique_anonymous_visitors) || 0,
        total: Number(uniqueVisitors.total_unique_visitors) || 0,
      },
      uniqueUsers: uniqueUsersResult.rows.map((row: any) => ({
        viewer_id: row.viewer_id,
        anonymous_id: row.anonymous_id,
        email: row.email,
        visit_count: Number(row.visit_count) || 0,
        last_visit: row.last_visit,
        first_visit: row.first_visit,
        total_time_spent: Number(row.total_time_spent) || 0,
        max_progress: Number(row.max_progress) || 0,
        is_authenticated: !!row.viewer_id,
      })),
      sessions: sessions,
      videoEvents: videoEvents,
      docEvents: docEvents,
    }
  },
}
