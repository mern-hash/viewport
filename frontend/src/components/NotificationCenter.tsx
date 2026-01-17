import { useNotifications } from '../hooks/useNotifications'
import { formatDistanceToNow } from 'date-fns'
import './NotificationCenter.css'

interface NotificationCenterProps {
  isOpen: boolean
  onClose: () => void
}

export default function NotificationCenter({ isOpen, onClose }: NotificationCenterProps) {
  const { notifications, unreadCount, markAsRead } = useNotifications()

  if (!isOpen) return null

  const eventMessages: Record<string, string> = {
    viewer_link_opened: 'opened your content',
    viewer_session_started: 'started viewing your content',
    milestone_25: 'reached 25%',
    milestone_50: 'reached 50%',
    milestone_90: 'reached 90%',
    milestone_100: 'completed',
    video_completed: 'completed watching',
    doc_completed: 'finished reading',
    comment_added: 'left a comment on your content',
  }

  const getNotificationIcon = (eventType: string) => {
    switch (eventType) {
      case 'comment_added':
        return '💬'
      case 'viewer_link_opened':
      case 'viewer_session_started':
        return '👁'
      case 'milestone_25':
      case 'milestone_50':
      case 'milestone_90':
      case 'milestone_100':
        return '🎯'
      case 'video_completed':
      case 'doc_completed':
        return '✅'
      default:
        return '📌'
    }
  }

  return (
    <div className="notification-overlay" onClick={onClose}>
      <div className="notification-center" onClick={(e) => e.stopPropagation()}>
        <div className="notification-header">
          <h2>Notifications</h2>
          <button className="close-button" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="notification-list">
          {notifications.length === 0 ? (
            <div className="empty-notifications">No notifications yet</div>
          ) : (
            notifications.map((notification) => (
              <div
                key={notification.id}
                className={`notification-item ${!notification.in_app_read ? 'unread' : ''} ${notification.event_type === 'comment_added' ? 'comment' : ''}`}
                onClick={() => !notification.in_app_read && markAsRead(notification.id)}
              >
                <span className="notification-icon">{getNotificationIcon(notification.event_type)}</span>
                <div className="notification-body">
                  <div className="notification-content">
                    <strong>{notification.viewer_name || 'Someone'}</strong>{' '}
                    {eventMessages[notification.event_type] || 'interacted with your content'}
                  </div>
                  <div className="notification-time">
                    {formatDistanceToNow(new Date(notification.sent_at), { addSuffix: true })}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
