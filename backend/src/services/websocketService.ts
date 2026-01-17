import { Server } from 'socket.io'

let ioInstance: Server | undefined

export function setupWebSocket(io: Server) {
  ioInstance = io

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id)

    // Join user room for notifications
    socket.on('join_user_room', (userId: string) => {
      socket.join(`user:${userId}`)
      console.log(`User ${userId} joined their notification room`)
    })

    // Leave user room
    socket.on('leave_user_room', (userId: string) => {
      socket.leave(`user:${userId}`)
    })

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id)
    })
  })
}

export function getIO() {
  return ioInstance
}
