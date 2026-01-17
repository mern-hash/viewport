import { useState } from 'react'
import { api } from '../services/api'
import './EditPermissionsModal.css'

interface EditPermissionsModalProps {
  contentId: string
  currentTitle: string
  currentPrivacyMode: string
  onClose: () => void
  onComplete: () => void
}

export default function EditPermissionsModal({
  contentId,
  currentTitle,
  currentPrivacyMode,
  onClose,
  onComplete,
}: EditPermissionsModalProps) {
  const [title, setTitle] = useState(currentTitle)
  const [privacyMode, setPrivacyMode] = useState<'public' | 'private' | 'comment_access' | 'password'>(currentPrivacyMode as any)
  const [password, setPassword] = useState('')
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Only require password if changing TO password mode (not already password mode)
    if (privacyMode === 'password' && !password.trim() && currentPrivacyMode !== 'password') {
      setError('Password is required for password-protected content')
      return
    }

    setUpdating(true)
    setError('')

    try {
      await api.patch(`/content/${contentId}`, {
        title: title.trim(),
        privacy_mode: privacyMode,
        password: privacyMode === 'password' ? password : undefined,
      })
      onComplete()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update content')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content edit-permissions-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Edit Content Settings</h2>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}

        <form onSubmit={handleSubmit} className="edit-permissions-form">
          <div className="form-group">
            <label htmlFor="edit-title">Title</label>
            <input
              id="edit-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter content title"
              required
            />
          </div>

          <div className="form-group">
            <label>Sharing Permission</label>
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
              <label htmlFor="edit-password">
                Password {currentPrivacyMode !== 'password' && <span className="required">*</span>}
              </label>
              <input
                id="edit-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={currentPrivacyMode === 'password' ? 'Enter new password (leave empty to keep current)' : 'Enter password'}
                required={currentPrivacyMode !== 'password'}
              />
              {currentPrivacyMode === 'password' && (
                <p className="form-hint">Leave empty to keep current password, or enter a new one</p>
              )}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" onClick={onClose} className="secondary-button" disabled={updating}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={updating}>
              {updating ? 'Updating...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
