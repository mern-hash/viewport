import { test, expect } from '@playwright/test'

test.describe('Authentication', () => {
  test('should sign up a new user', async ({ page }) => {
    await page.goto('/signup')
    
    await page.fill('input[type="email"]', `test-${Date.now()}@example.com`)
    await page.fill('input[type="password"]', 'password123')
    await page.click('button[type="submit"]')
    
    // Should redirect to dashboard after signup
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('should sign in existing user', async ({ page }) => {
    // First sign up
    await page.goto('/signup')
    const email = `test-${Date.now()}@example.com`
    await page.fill('input[type="email"]', email)
    await page.fill('input[type="password"]', 'password123')
    await page.click('button[type="submit"]')
    
    // Wait for redirect
    await page.waitForURL(/\/dashboard/)
    
    // Sign out
    await page.click('text=Sign Out')
    
    // Sign in
    await page.goto('/login')
    await page.fill('input[type="email"]', email)
    await page.fill('input[type="password"]', 'password123')
    await page.click('button[type="submit"]')
    
    // Should redirect to dashboard
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('should show error for invalid credentials', async ({ page }) => {
    await page.goto('/login')
    await page.fill('input[type="email"]', 'invalid@example.com')
    await page.fill('input[type="password"]', 'wrongpassword')
    await page.click('button[type="submit"]')
    
    // Should show error message
    await expect(page.locator('text=/invalid|error/i')).toBeVisible()
  })
})
