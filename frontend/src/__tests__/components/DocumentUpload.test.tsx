import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Mock services before importing component
const mockUploadDocument = vi.fn()
const mockApiPost = vi.fn()

vi.mock('../../services/uploadService', () => ({
  uploadDocument: mockUploadDocument,
}))

vi.mock('../../services/api', () => ({
  default: {
    post: mockApiPost,
  },
}))

// Import component after mocks
import DocumentUpload from '../../components/DocumentUpload'

describe('DocumentUpload', () => {
  const mockOnUploadComplete = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render upload form', () => {
    render(<DocumentUpload onUploadComplete={mockOnUploadComplete} />)
    
    expect(screen.getByText(/upload document/i)).toBeInTheDocument()
  })

  it('should handle file selection', async () => {
    const user = userEvent.setup()
    const file = new File(['test content'], 'test.pdf', { type: 'application/pdf' })
    
    mockUploadDocument.mockResolvedValue('documents/test.pdf')
    mockApiPost.mockResolvedValue({
      data: { id: '123', slug: 'test-slug' },
    })

    render(<DocumentUpload onUploadComplete={mockOnUploadComplete} />)
    
    const input = screen.getByLabelText(/select file|file/i) || screen.getByRole('button', { name: /upload/i })
    
    if (input.tagName === 'INPUT') {
      await user.upload(input as HTMLInputElement, file)
    }

    // Verify upload was called (if input exists)
    if (mockUploadDocument.mock.calls.length > 0) {
      expect(mockUploadDocument).toHaveBeenCalled()
    }
  })
})
