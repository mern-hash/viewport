import { useState } from 'react'
import './PasswordPrompt.css'

interface PasswordPromptProps {
  title: string
  onSubmit: (password: string) => void
  error?: string
}

export default function PasswordPrompt({ title, onSubmit, error }: PasswordPromptProps) {
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password.trim()) return

    setLoading(true)
    try {
      await onSubmit(password)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="password-prompt-container">
      <div className="password-prompt-card">
        <h2>{title}</h2>
        <p className="password-prompt-message">This content is password protected</p>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              autoFocus
            />
          </div>
          <button type="submit" disabled={loading || !password.trim()} className="primary-button">
            {loading ? 'Verifying...' : 'Access Content'}
          </button>
        </form>
      </div>
    </div>
  )
}
