import { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../services/api'
import { analyticsService } from '../services/analyticsService'
import VideoPlayer from '../components/VideoPlayer'
import DocumentViewer from '../components/DocumentViewer'
import PasswordPrompt from '../components/PasswordPrompt'
import { getAnonymousId } from '../utils/anonymousId'
import './ContentView.css'

interface Content {
  id: string
  type: 'video' | 'document'
  title: string
  privacy_mode: string
  asset: {
    storage_path: string
    mime_type: string
  }
}

export default function ContentView() {
  const { slug } = useParams<{ slug: string }>()
  const [content, setContent] = useState<Content | null>(null)
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [requiresPassword, setRequiresPassword] = useState(false)
  const [verifiedPassword, setVerifiedPassword] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const loadingRef = useRef(false)

  useEffect(() => {
    if (slug) {
      loadContent()
    }
  }, [slug])

  const loadContent = async () => {
    // Prevent concurrent loads
    if (loadingRef.current) {
      return
    }
    
    loadingRef.current = true
    try {
      setLoading(true)
      setError('')

      // Get content by slug (without password first to check if required)
      try {
        const contentResponse = await api.get(`/content/slug/${slug}`)
        const contentData = contentResponse.data

        // Create session
        const anonymousId = getAnonymousId()
        const sessionResponse = await api.post('/analytics/sessions', {
          content_id: contentData.id,
          anonymous_id: anonymousId,
        })
        setSessionId(sessionResponse.data.id)

        // Track link opened
        analyticsService.trackVideoEvent(sessionResponse.data.id, {
          event_type: 'viewer_link_opened',
          playhead_seconds: 0,
        })

        // Get signed URL
        const urlResponse = await api.get(`/content/${contentData.id}/url`)
        
        // Batch state updates to avoid multiple re-renders
        setSignedUrl(urlResponse.data.url)
        setContent(contentData)
      } catch (err: any) {
        // Check if password is required
        if (err.response?.status === 401 && err.response?.data?.requiresPassword) {
          // Extract content info from error response
          const contentInfo = err.response.data.content
          if (contentInfo) {
            setRequiresPassword(true)
            setContent(contentInfo as Content)
            setLoading(false)
            loadingRef.current = false
            return
          }
        }
        // For other errors, show error message
        setError(err.response?.data?.error || 'Failed to load content')
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load content')
    } finally {
      setLoading(false)
      loadingRef.current = false
    }
  }

  const handlePasswordSubmit = async (password: string) => {
    try {
      setError('')
      setLoading(true)
      // Verify password and get content
      const contentResponse = await api.get(`/content/slug/${slug}`, {
        params: { password },
      })
      const contentData = contentResponse.data

      // Store verified password for URL access
      setVerifiedPassword(password)

      // Create session
      const anonymousId = getAnonymousId()
      const sessionResponse = await api.post('/analytics/sessions', {
        content_id: contentData.id,
        anonymous_id: anonymousId,
      })
      setSessionId(sessionResponse.data.id)

      // Track link opened
      analyticsService.trackVideoEvent(sessionResponse.data.id, {
        event_type: 'viewer_link_opened',
        playhead_seconds: 0,
      })

      // Get signed URL with password for password-protected content
      const urlResponse = await api.get(`/content/${contentData.id}/url`, {
        params: contentData.privacy_mode === 'password' ? { password } : {},
      })
      setSignedUrl(urlResponse.data.url)

      setContent(contentData)
      setRequiresPassword(false)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Invalid password')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="content-view-loading">Loading...</div>
  }

  if (error && !requiresPassword) {
    return <div className="content-view-error">{error}</div>
  }

  if (requiresPassword && content) {
    return (
      <PasswordPrompt
        title={content.title}
        onSubmit={handlePasswordSubmit}
        error={error}
      />
    )
  }

  if (!content || !signedUrl || !sessionId) {
    return <div className="content-view-error">Failed to load content</div>
  }

  return (
    <div className="content-view">
      <div className="content-header">
        <h1>{content.title}</h1>
      </div>
      <div className="content-player">
        {content.type === 'video' ? (
          <VideoPlayer
            url={signedUrl}
            contentId={content.id}
            sessionId={sessionId}
            privacyMode={content.privacy_mode}
          />
        ) : (
          <DocumentViewer
            url={signedUrl}
            contentId={content.id}
            sessionId={sessionId}
            privacyMode={content.privacy_mode}
          />
        )}
      </div>
    </div>
  )
}
