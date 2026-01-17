import { db } from './database.js'
import { contentService } from './contentService.js'

interface CreateNotificationData {
  content_id: string
  event_type: string
  viewer_id?: string
  anonymous_id?: string
}

export const notificationService = {
  async createNotification(data: CreateNotificationData) {
    // Get content owner
    const content = await contentService.getContentById(data.content_id)
    if (!content) {
      throw new Error('Content not found')
    }

    // Get viewer name if authenticated
    let viewerName: string | undefined
    if (data.viewer_id) {
      // For local dev, just use the ID
      viewerName = `User ${data.viewer_id.substring(0, 8)}`
    } else {
      viewerName = 'Anonymous Viewer'
    }

    // Create notification
    const notificationResult = await db.query(
      `INSERT INTO notifications (owner_id, event_type, content_id, viewer_id, viewer_name, anonymous_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        content.owner_id,
        data.event_type,
        data.content_id,
        data.viewer_id || null,
        viewerName,
        data.anonymous_id || null,
        'pending',
      ]
    )

    if (notificationResult.rows.length === 0) {
      throw new Error('Failed to create notification')
    }

    const notification = notificationResult.rows[0]

    // Send email notification (async, don't wait)
    this.sendEmailNotification(notification).catch(console.error)

    // Emit WebSocket event
    this.emitNotificationEvent(notification)

    return notification
  },

  async sendEmailNotification(notification: any): Promise<void> {
    // For local dev, just mark as sent
    await db.query(
      'UPDATE notifications SET email_sent = true, status = $1 WHERE id = $2',
      ['sent', notification.id]
    )

    // Get owner email from database
    const userResult = await db.query(
      'SELECT email FROM auth.users WHERE id = $1',
      [notification.owner_id]
    )

    const email = userResult.rows[0]?.email || 'unknown@example.com'
    console.log(`Email notification would be sent to ${email} for notification ${notification.id}`)
  },

  emitNotificationEvent(notification: any): void {
    // This will be handled by WebSocket service
    // Import dynamically to avoid circular dependency
    import('./websocketService.js').then(({ getIO }) => {
      const io = getIO()
      if (io) {
        io.to(`user:${notification.owner_id}`).emit('notification', notification)
      }
    }).catch(console.error)
  },

  async getNotifications(ownerId: string, limit: number = 50) {
    const result = await db.query(
      'SELECT * FROM notifications WHERE owner_id = $1 ORDER BY sent_at DESC LIMIT $2',
      [ownerId, limit]
    )

    return result.rows
  },

  async markAsRead(notificationId: string, ownerId: string) {
    await db.query(
      'UPDATE notifications SET in_app_read = true WHERE id = $1 AND owner_id = $2',
      [notificationId, ownerId]
    )
  },
}
