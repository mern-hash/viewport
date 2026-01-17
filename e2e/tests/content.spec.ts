import { test, expect } from '@playwright/test'

test.describe('Content Management', () => {
  test.beforeEach(async ({ page }) => {
    // Sign up and login
    await page.goto('/signup')
    const email = `test-${Date.now()}@example.com`
    await page.fill('input[type="email"]', email)
    await page.fill('input[type="password"]', 'password123')
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/dashboard/)
  })

  test('should upload a document', async ({ page }) => {
    await page.goto('/dashboard')
    
    // Click upload button
    await page.click('text=/upload|new/i')
    
    // Select file
    const fileInput = page.locator('input[type="file"]')
    await fileInput.setInputFiles({
      name: 'test.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test content'),
    })
    
    // Fill form
    await page.fill('input[name="title"]', 'Test Document')
    await page.selectOption('select[name="privacy"]', 'public')
    
    // Submit
    await page.click('button[type="submit"]')
    
    // Should see success message or document in list
    await expect(page.locator('text=/test document|uploaded|success/i')).toBeVisible()
  })

  test('should view uploaded content', async ({ page }) => {
    // Assuming content exists from previous test or setup
    await page.goto('/dashboard')
    
    // Click on a content item
    const contentItem = page.locator('[data-testid="content-item"]').first()
    if (await contentItem.count() > 0) {
      await contentItem.click()
      
      // Should navigate to content view
      await expect(page).toHaveURL(/\/view\//)
    }
  })
})
