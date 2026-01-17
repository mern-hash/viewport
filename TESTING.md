# Testing Guide

This document describes the testing setup and how to run tests for the ViewPulse application.

## Test Structure

### Backend Tests
- **Location**: `backend/__tests__/`
- **Framework**: Jest with TypeScript support
- **Coverage**: Services, routes, and middleware

### Frontend Tests
- **Location**: `frontend/src/__tests__/`
- **Framework**: Vitest with React Testing Library
- **Coverage**: Components and services

### E2E Tests
- **Location**: `e2e/tests/`
- **Framework**: Playwright
- **Coverage**: End-to-end user flows

## Running Tests

### Backend Tests
```bash
cd backend
npm test              # Run all tests
npm run test:watch    # Watch mode
npm run test:coverage # With coverage report
```

### Frontend Tests
```bash
cd frontend
npm test              # Run all tests
npm run test:ui       # UI mode
npm run test:coverage # With coverage report
```

### E2E Tests
```bash
cd e2e
npm test              # Run all E2E tests
npm run test:ui       # UI mode
npm run test:headed   # Headed browser
```

### All Tests
```bash
# From root directory
npm test              # Run all workspace tests
npm run test:backend  # Backend only
npm run test:frontend # Frontend only
npm run test:e2e     # E2E only
```

## Test Coverage Requirements

- **Branches**: 80%
- **Functions**: 80%
- **Lines**: 80%
- **Statements**: 80%

## CI/CD

Tests run automatically on:
- Push to `main` or `develop` branches
- Pull requests to `main` or `develop`

The CI pipeline includes:
1. Backend unit and integration tests
2. Frontend component tests
3. E2E tests
4. Linting
5. Coverage reporting

## Multi-Tenant Testing

All tests respect tenant isolation:
- Each test creates its own tenant
- Tests verify tenant boundaries are enforced
- RLS policies are tested to ensure data isolation

## Writing Tests

### Backend Test Example
```typescript
describe('ContentService', () => {
  it('should create content with tenant_id', async () => {
    const content = await contentService.createContent({
      // ... test data
    })
    expect(content.tenant_id).toBeDefined()
  })
})
```

### Frontend Test Example
```typescript
describe('DocumentUpload', () => {
  it('should render upload form', () => {
    render(<DocumentUpload />)
    expect(screen.getByText(/upload/i)).toBeInTheDocument()
  })
})
```

### E2E Test Example
```typescript
test('should sign up a new user', async ({ page }) => {
  await page.goto('/signup')
  await page.fill('input[type="email"]', 'test@example.com')
  await page.click('button[type="submit"]')
  await expect(page).toHaveURL(/\/dashboard/)
})
```
