import { useState, useRef } from 'react'
import { uploadDocument } from '../services/uploadService'
import { api } from '../services/api'
import './DocumentUpload.css'

interface DocumentUploadProps {
  onClose: () => void
  onComplete: () => void
}

export default function DocumentUpload({ onClose, onComplete }: DocumentUploadProps) {
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [privacyMode, setPrivacyMode] = useState<'public' | 'private' | 'comment_access' | 'password'>('public')
  const [password, setPassword] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) {
      if (selectedFile.type !== 'application/pdf') {
        setError('Please select a PDF file')
        return
      }
      setFile(selectedFile)
      if (!title) {
        setTitle(selectedFile.name.replace('.pdf', ''))
      }
      setError('')
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile && droppedFile.type === 'application/pdf') {
      setFile(droppedFile)
      if (!title) {
        setTitle(droppedFile.name.replace('.pdf', ''))
      }
      setError('')
    } else {
      setError('Please drop a PDF file')
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleUpload = async () => {
    if (!file || !title.trim()) {
      setError('Please provide a title and select a file')
      return
    }

    if (privacyMode === 'password' && !password.trim()) {
      setError('Password is required for password-protected content')
      return
    }

    setUploading(true)
    setError('')

    try {
      // Upload file first
      const storagePath = await uploadDocument(file, (progress) => {
        setUploadProgress(progress)
      })

      // Then create content record
      await api.post('/content', {
        type: 'document',
        title: title.trim(),
        privacy_mode: privacyMode,
        password: privacyMode === 'password' ? password : undefined,
        storage_path: storagePath,
        size: file.size,
        mime_type: file.type,
        pages: 0, // Will be extracted on backend if possible
      })

      onComplete()
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to upload document')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content document-upload-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Upload Document</h2>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}

        <div className="upload-form">
          <div className="form-group">
            <label htmlFor="title">Title</label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter document title"
              required
            />
          </div>

          <div className="form-group">
            <label>File</label>
            <div
              className="drop-zone"
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => fileInputRef.current?.click()}
            >
              {file ? (
                <div className="file-selected">
                  <span>📄 {file.name}</span>
                  <span className="file-size">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                </div>
              ) : (
                <div className="drop-zone-content">
                  <p>Click or drag PDF file here</p>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              onChange={handleFileSelect}
              style={{ display: 'none' }}
            />
          </div>

          <div className="form-group">
            <label htmlFor="privacyMode">Sharing Permission</label>
            <div className="privacy-options">
              <label className={`privacy-option ${privacyMode === 'public' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="privacyMode"
                  value="public"
                  checked={privacyMode === 'public'}
                  onChange={(e) => setPrivacyMode(e.target.value as any)}
                />
                <div className="privacy-option-content">
                  <span className="privacy-icon">🌐</span>
                  <div className="privacy-text">
                    <strong>Public</strong>
                    <span>Anyone can view and comment</span>
                  </div>
                </div>
              </label>
              
              <label className={`privacy-option ${privacyMode === 'comment_access' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="privacyMode"
                  value="comment_access"
                  checked={privacyMode === 'comment_access'}
                  onChange={(e) => setPrivacyMode(e.target.value as any)}
                />
                <div className="privacy-option-content">
                  <span className="privacy-icon">💬</span>
                  <div className="privacy-text">
                    <strong>Comment Access</strong>
                    <span>Anyone with link can view and comment</span>
                  </div>
                </div>
              </label>
              
              <label className={`privacy-option ${privacyMode === 'private' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="privacyMode"
                  value="private"
                  checked={privacyMode === 'private'}
                  onChange={(e) => setPrivacyMode(e.target.value as any)}
                />
                <div className="privacy-option-content">
                  <span className="privacy-icon">🔒</span>
                  <div className="privacy-text">
                    <strong>Private</strong>
                    <span>View only, no comments allowed</span>
                  </div>
                </div>
              </label>
              
              <label className={`privacy-option ${privacyMode === 'password' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="privacyMode"
                  value="password"
                  checked={privacyMode === 'password'}
                  onChange={(e) => setPrivacyMode(e.target.value as any)}
                />
                <div className="privacy-option-content">
                  <span className="privacy-icon">🔑</span>
                  <div className="privacy-text">
                    <strong>Password Protected</strong>
                    <span>Requires password to access</span>
                  </div>
                </div>
              </label>
            </div>
          </div>

          {privacyMode === 'password' && (
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>
          )}

          {uploading && (
            <div>
              <p>Uploading... {uploadProgress}%</p>
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="modal-actions">
            <button onClick={onClose} className="secondary-button" disabled={uploading}>
              Cancel
            </button>
            <button
              onClick={handleUpload}
              className="primary-button"
              disabled={!file || !title.trim() || uploading}
            >
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
