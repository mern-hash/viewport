import { db } from './database.js'
import { v4 as uuidv4 } from 'uuid'

interface CreateSessionData {
  content_id: string
  viewer_id?: string
  anonymous_id?: string
  ip_hash?: string
}

export const sessionService = {
  async createSession(data: CreateSessionData) {
    const result = await db.query(
      `INSERT INTO viewer_sessions (content_id, viewer_id, anonymous_id, ip_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [data.content_id, data.viewer_id || null, data.anonymous_id || null, data.ip_hash || null]
    )

    if (result.rows.length === 0) {
      throw new Error('Failed to create session')
    }

    return result.rows[0]
  },

  async updateSession(
    sessionId: string,
    updates: {
      max_progress_percent?: number
      total_watch_seconds?: number
      last_playhead_seconds?: number
      ended_at?: Date
    }
  ) {
    const setClause: string[] = []
    const values: any[] = []
    let paramIndex = 1

    if (updates.max_progress_percent !== undefined) {
      setClause.push(`max_progress_percent = $${paramIndex++}`)
      values.push(updates.max_progress_percent)
    }
    if (updates.total_watch_seconds !== undefined) {
      setClause.push(`total_watch_seconds = $${paramIndex++}`)
      values.push(updates.total_watch_seconds)
    }
    if (updates.last_playhead_seconds !== undefined) {
      setClause.push(`last_playhead_seconds = $${paramIndex++}`)
      values.push(updates.last_playhead_seconds)
    }
    if (updates.ended_at !== undefined) {
      setClause.push(`ended_at = $${paramIndex++}`)
      values.push(updates.ended_at)
    }

    if (setClause.length === 0) {
      return await this.getSession(sessionId)
    }

    values.push(sessionId)
    const result = await db.query(
      `UPDATE viewer_sessions SET ${setClause.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    )

    if (result.rows.length === 0) {
      throw new Error('Failed to update session')
    }

    return result.rows[0]
  },

  async getSession(sessionId: string) {
    const result = await db.query(
      'SELECT * FROM viewer_sessions WHERE id = $1',
      [sessionId]
    )

    if (result.rows.length === 0) {
      return null
    }

    return result.rows[0]
  },
}
