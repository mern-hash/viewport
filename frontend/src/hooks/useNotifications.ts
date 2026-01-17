import { useState, useEffect } from 'react'
import { io, Socket } from 'socket.io-client'
import { api } from '../services/api'
import { useAuth } from '../contexts/AuthContext'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

interface Notification {
  id: string
  event_type: string
  content_id: string
  viewer_name?: string
  sent_at: string
  in_app_read: boolean
}

export function useNotifications() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [socket, setSocket] = useState<Socket | null>(null)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    if (!user) return

    // Fetch initial notifications
    fetchNotifications()

    // Connect to WebSocket
    const newSocket = io(API_URL, {
      transports: ['websocket'],
    })

    newSocket.on('connect', () => {
      newSocket.emit('join_user_room', user.id)
    })

    newSocket.on('notification', (notification: Notification) => {
      setNotifications((prev) => [notification, ...prev])
      setUnreadCount((prev) => prev + 1)
    })

    setSocket(newSocket)

    return () => {
      newSocket.disconnect()
    }
  }, [user])

  const fetchNotifications = async () => {
    try {
      const response = await api.get('/notifications')
      setNotifications(response.data)
      setUnreadCount(response.data.filter((n: Notification) => !n.in_app_read).length)
    } catch (error) {
      console.error('Failed to fetch notifications:', error)
    }
  }

  const markAsRead = async (notificationId: string) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`)
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, in_app_read: true } : n))
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
    } catch (error) {
      console.error('Failed to mark notification as read:', error)
    }
  }

  return {
    notifications,
    unreadCount,
    markAsRead,
    refresh: fetchNotifications,
  }
}
