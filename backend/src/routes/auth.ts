import express from 'express'
import { db } from '../services/database.js'
import bcrypt from 'bcryptjs'
import { v4 as uuidv4 } from 'uuid'
import { z } from 'zod'

const router = express.Router()

const signUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  tenant_name: z.string().optional(),
})

const signInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

// Sign up
router.post('/signup', async (req, res) => {
  try {
    const { email, password, tenant_name } = signUpSchema.parse(req.body)

    // Check if user already exists
    const existingUser = await db.query(
      'SELECT id FROM auth.users WHERE email = $1',
      [email.toLowerCase()]
    )

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' })
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10)
    const userId = uuidv4()
    const tenantId = uuidv4()

    // Create tenant (or use existing if tenant_name provided and exists)
    let finalTenantId = tenantId
    if (tenant_name) {
      const tenantSlug = tenant_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      const existingTenant = await db.query(
        'SELECT id FROM tenants WHERE slug = $1',
        [tenantSlug]
      )
      
      if (existingTenant.rows.length > 0) {
        finalTenantId = existingTenant.rows[0].id
      } else {
        await db.query(
          `INSERT INTO tenants (id, name, slug, created_at, updated_at)
           VALUES ($1, $2, $3, NOW(), NOW())`,
          [tenantId, tenant_name, tenantSlug]
        )
      }
    } else {
      // Create default tenant for user
      const tenantSlug = `tenant-${userId.substring(0, 8)}`
      await db.query(
        `INSERT INTO tenants (id, name, slug, created_at, updated_at)
         VALUES ($1, $2, $3, NOW(), NOW())`,
        [tenantId, `Tenant for ${email}`, tenantSlug]
      )
    }

    // Create user in auth.users (mimicking Supabase auth structure)
    await db.query(
      `INSERT INTO auth.users (id, email, encrypted_password, tenant_id, email_confirmed_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW(), NOW())`,
      [userId, email.toLowerCase(), passwordHash, finalTenantId]
    )

    // For now, return a simple token (in production, use JWT)
    res.status(201).json({
      user: {
        id: userId,
        email: email.toLowerCase(),
        tenant_id: finalTenantId,
      },
      access_token: `local_${userId}`, // Simple token for local dev
    })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    res.status(500).json({ error: error.message })
  }
})

// Sign in
router.post('/signin', async (req, res) => {
  try {
    const { email, password } = signInSchema.parse(req.body)

    // Find user
    const userResult = await db.query(
      'SELECT id, email, encrypted_password, tenant_id FROM auth.users WHERE email = $1',
      [email.toLowerCase()]
    )

    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    const user = userResult.rows[0]

    // Verify password
    const isValid = await bcrypt.compare(password, user.encrypted_password)
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        tenant_id: user.tenant_id,
      },
      access_token: `local_${user.id}`, // Simple token for local dev
    })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    res.status(500).json({ error: error.message })
  }
})

// Get current user
router.get('/user', async (req, res) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const token = authHeader.substring(7)
    if (!token.startsWith('local_')) {
      return res.status(401).json({ error: 'Invalid token' })
    }

    const userId = token.replace('local_', '')

    const userResult = await db.query(
      'SELECT id, email, tenant_id FROM auth.users WHERE id = $1',
      [userId]
    )

    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' })
    }

    res.json({
      user: {
        id: userResult.rows[0].id,
        email: userResult.rows[0].email,
        tenant_id: userResult.rows[0].tenant_id,
      },
    })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

export default router
