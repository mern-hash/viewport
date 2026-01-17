import { db } from '../src/services/database.js'
import dotenv from 'dotenv'
import { readFileSync } from 'fs'
import { join } from 'path'

dotenv.config()

// Setup test database connection
beforeAll(async () => {
  // Ensure test database is ready
  await db.query('SELECT 1')
  
  // Run migrations if needed (idempotent)
  try {
    // Check if tenants table exists
    const checkResult = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants'
      )
    `)
    
    if (!checkResult.rows[0].exists) {
      // Run migration
      const migrationPath = join(process.cwd(), '..', 'supabase', 'migrations', '003_multi_tenant_rls.sql')
      const migrationSQL = readFileSync(migrationPath, 'utf-8')
      await db.query(migrationSQL)
    }
  } catch (error) {
    console.warn('Migration check failed, continuing:', error)
  }
})

afterAll(async () => {
  await db.pool.end()
})

// Clean up test data after each test
afterEach(async () => {
  // Clean up test data if needed
  // This can be customized based on test requirements
})
