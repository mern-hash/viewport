import { Request, Response, NextFunction } from 'express'
import { db } from '../services/database.js'

export interface AuthRequest extends Request {
  user?: {
    id: string
    email: string
    tenant_id: string
  }
}

export async function authenticateUser(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const token = authHeader.substring(7)

  // Check token prefix (configurable via env)
  const tokenPrefix = process.env.AUTH_TOKEN_PREFIX || 'local_'
  if (!token.startsWith(tokenPrefix)) {
    return res.status(401).json({ error: 'Invalid token format' })
  }

  const userId = token.replace(tokenPrefix, '')

  try {
    const userResult = await db.query(
      'SELECT id, email, tenant_id FROM auth.users WHERE id = $1',
      [userId]
    )

    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' })
    }

    const user = userResult.rows[0]
    
    if (!user.tenant_id) {
      return res.status(401).json({ error: 'User has no tenant assigned' })
    }

    req.user = {
      id: user.id,
      email: user.email,
      tenant_id: user.tenant_id,
    }

    // Set tenant context for RLS
    await db.query('SELECT set_tenant_context($1, $2)', [user.tenant_id, user.id])

    next()
  } catch (error) {
    console.error('Authentication error:', error)
    return res.status(401).json({ error: 'Authentication failed' })
  }
}
