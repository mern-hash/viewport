import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { useNotifications } from '../hooks/useNotifications'
import RecordingWidget from '../components/RecordingWidget'
import DocumentUpload from '../components/DocumentUpload'
import NotificationCenter from '../components/NotificationCenter'
import EditPermissionsModal from '../components/EditPermissionsModal'
import VideoEditorModal from '../components/VideoEditorModal'
import ThemeToggle from '../components/ThemeToggle'
import ContentThumbnail from '../components/ContentThumbnail'
import CommentsModal from '../components/CommentsModal'
import './Dashboard.css'

interface Content {
  id: string
  type: 'video' | 'document'
  title: string
  created_at: string
  privacy_mode: string
  slug: string
  file_url?: string
  engagement?: {
    unique_viewers: number
    total_plays: number
  }
}

interface CommentInfo {
  count: number
  recent_comments: {
    id: string
    text: string
    viewer_name: string
    selected_text?: string
    created_at: string
    resolved?: boolean
  }[]
}

type TabType = 'all' | 'videos' | 'documents'

export default function Dashboard() {
  const { user, signOut, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [content, setContent] = useState<Content[]>([])
  const [loading, setLoading] = useState(true)
  const [showRecordingModal, setShowRecordingModal] = useState(false)
  const [showDocumentUpload, setShowDocumentUpload] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [editingContent, setEditingContent] = useState<Content | null>(null)
  const [editingVideo, setEditingVideo] = useState<{ id: string; title: string; url: string } | null>(null)
  const [commentCounts, setCommentCounts] = useState<Record<string, CommentInfo>>({})
  const [showCommentsModal, setShowCommentsModal] = useState(false)
  const [selectedContentForComments, setSelectedContentForComments] = useState<Content | null>(null)
  const [activeTab, setActiveTab] = useState<TabType>('all')
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set())
  const [isDeleting, setIsDeleting] = useState(false)
  const { unreadCount } = useNotifications()

  useEffect(() => {
    // Only fetch content if user is authenticated
    if (!authLoading && user) {
      fetchContent()
    } else if (!authLoading && !user) {
      // User not authenticated, redirect will happen via API interceptor
      setLoading(false)
    }
  }, [user, authLoading])

  const fetchContent = async () => {
    try {
      const response = await api.get('/content')
      setContent(response.data)
      
      if (response.data.length > 0) {
        const contentIds = response.data.map((c: Content) => c.id)
        fetchCommentCounts(contentIds)
      }
    } catch (error: any) {
      // Error is already handled by API interceptor for 401
      // Only log other errors
      if (error.response?.status !== 401) {
        console.error('Failed to fetch content:', error)
      }
    } finally {
      setLoading(false)
    }
  }

  const fetchCommentCounts = async (contentIds: string[]) => {
    try {
      const response = await api.post('/comments/counts', { content_ids: contentIds })
      setCommentCounts(response.data)
    } catch (error) {
      console.error('Failed to fetch comment counts:', error)
    }
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const handleContentCreated = () => {
    fetchContent()
    setShowRecordingModal(false)
    setShowDocumentUpload(false)
  }

  // Memoized callbacks for VideoEditorModal to prevent re-renders
  const handleVideoEditorClose = useCallback(() => {
    setEditingVideo(null)
  }, [])

  const handleVideoEditorSaved = useCallback(() => {
    setEditingVideo(null)
    fetchContent()
  }, [])

  const handleEditVideo = async (item: Content) => {
    try {
      // Get the video URL
      const response = await api.get(`/content/${item.id}/url`)
      setEditingVideo({
        id: item.id,
        title: item.title,
        url: response.data.url,
      })
    } catch (error) {
      console.error('Failed to get video URL:', error)
    }
  }

  const handleShowComments = (item: Content) => {
    setSelectedContentForComments(item)
    setShowCommentsModal(true)
  }

  const handleToggleSelect = (itemId: string) => {
    setSelectedItems(prev => {
      const newSet = new Set(prev)
      if (newSet.has(itemId)) {
        newSet.delete(itemId)
      } else {
        newSet.add(itemId)
      }
      return newSet
    })
  }

  const handleSelectAll = () => {
    const currentContent = activeTab === 'videos' 
      ? videos 
      : activeTab === 'documents' 
      ? documents 
      : content
    
    if (selectedItems.size === currentContent.length) {
      setSelectedItems(new Set())
    } else {
      setSelectedItems(new Set(currentContent.map(c => c.id)))
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedItems.size === 0) return
    
    const confirmMessage = selectedItems.size === 1
      ? 'Are you sure you want to delete this item?'
      : `Are you sure you want to delete ${selectedItems.size} items?`
    
    if (!confirm(confirmMessage)) return

    try {
      setIsDeleting(true)
      const ids = Array.from(selectedItems)
      
      if (ids.length === 1) {
        await api.delete(`/content/${ids[0]}`)
      } else {
        await api.post('/content/bulk-delete', { ids })
      }
      
      setSelectedItems(new Set())
      fetchContent()
    } catch (error: any) {
      console.error('Failed to delete content:', error)
      alert(error.response?.data?.error || 'Failed to delete content')
    } finally {
      setIsDeleting(false)
    }
  }

  const getShareUrl = (slug: string) => {
    return `${window.location.origin}/view/${slug}`
  }

  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text)
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
    })
  }

  const formatTime = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)

    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes}m ago`
    if (hours < 24) return `${hours}h ago`
    if (days < 7) return `${days}d ago`
    return date.toLocaleDateString()
  }

  // Filter content based on active tab
  const videos = content.filter(c => c.type === 'video')
  const documents = content.filter(c => c.type === 'document')

  // Calculate stats
  const totalViews = content.reduce((sum, c) => sum + (c.engagement?.unique_viewers || 0), 0)
  const totalComments = Object.values(commentCounts).reduce((sum, c) => sum + c.count, 0)

  const getPrivacyIcon = (mode: string) => {
    switch (mode) {
      case 'public': return '🌐'
      case 'private': return '🔒'
      case 'password': return '🔑'
      case 'comment_access': return '💬'
      default: return '📄'
    }
  }

  // Download handler
  const handleDownload = async (item: Content) => {
    if (!item.file_url) {
      alert('File URL not available')
      return
    }

    try {
      const response = await fetch(item.file_url)
      if (!response.ok) throw new Error('Failed to fetch file')
      
      const blob = await response.blob()
      const blobUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      
      // Extract filename from URL or use content title
      const urlParts = item.file_url.split('/')
      const urlFileName = urlParts[urlParts.length - 1]
      const extension = item.type === 'video' ? '.webm' : '.pdf'
      const fileName = urlFileName ? decodeURIComponent(urlFileName) : `${item.title}${extension}`
      
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(blobUrl)
    } catch (error) {
      console.error('Failed to download file:', error)
      alert('Failed to download file. Please try again.')
    }
  }

  return (
    <div className="dashboard-new">
      {/* Header */}
      <header className="dash-header">
        <div className="dash-header-left">
          <div className="dash-logo">
            <span className="logo-icon">📺</span>
            <span className="logo-text">ViewPulse</span>
          </div>
        </div>
        <div className="dash-header-right">
          <ThemeToggle />
          <button
            onClick={() => setShowNotifications(true)}
            className="header-btn notification-btn"
          >
            🔔
            {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
          </button>
          <div className="user-menu">
            <span className="user-avatar">{user?.email?.[0].toUpperCase()}</span>
            <span className="user-email">{user?.email}</span>
            <button onClick={handleSignOut} className="signout-btn">
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Stats Overview */}
      <section className="dash-stats">
        <div className="stat-card">
          <div className="stat-icon">🎬</div>
          <div className="stat-info">
            <span className="stat-value">{videos.length}</span>
            <span className="stat-label">Videos</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">📄</div>
          <div className="stat-info">
            <span className="stat-value">{documents.length}</span>
            <span className="stat-label">Documents</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">👁</div>
          <div className="stat-info">
            <span className="stat-value">{totalViews}</span>
            <span className="stat-label">Total Views</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">💬</div>
          <div className="stat-info">
            <span className="stat-value">{totalComments}</span>
            <span className="stat-label">Comments</span>
          </div>
        </div>
      </section>

      {/* Content Sections */}
      <section className={`dash-content ${selectedItems.size > 0 ? 'selection-mode' : ''}`}>
        {/* Selection Bar */}
        {selectedItems.size > 0 && (
          <div className="selection-bar">
            <div className="selection-info">
              <span className="selection-count">
                {selectedItems.size} {selectedItems.size === 1 ? 'item' : 'items'} selected
              </span>
            </div>
            <div className="selection-actions">
              <button
                className="selection-btn selection-cancel-btn"
                onClick={() => setSelectedItems(new Set())}
              >
                Cancel
              </button>
              <button
                className="selection-btn selection-delete-btn"
                onClick={handleDeleteSelected}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : `Delete ${selectedItems.size}`}
              </button>
            </div>
          </div>
        )}

        <div className="content-header">
          <div className="content-header-left">
            <div className="content-tabs">
              <button 
                className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('all')
                  setSelectedItems(new Set())
                }}
              >
                All ({content.length})
              </button>
              <button 
                className={`tab-btn ${activeTab === 'videos' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('videos')
                  setSelectedItems(new Set())
                }}
              >
                <span className="tab-icon">🎬</span>
                Videos ({videos.length})
              </button>
              <button 
                className={`tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('documents')
                  setSelectedItems(new Set())
                }}
              >
                <span className="tab-icon">📄</span>
                Documents ({documents.length})
              </button>
            </div>
          </div>
          <div className="content-header-actions">
            <label className="select-all-checkbox">
              <input
                type="checkbox"
                checked={
                  (() => {
                    const currentContent = activeTab === 'videos' 
                      ? videos 
                      : activeTab === 'documents' 
                      ? documents 
                      : content
                    return currentContent.length > 0 && selectedItems.size === currentContent.length
                  })()
                }
                onChange={handleSelectAll}
                onClick={(e) => e.stopPropagation()}
              />
              <span className="select-all-label">Select All</span>
            </label>
            <div className="action-buttons-separator"></div>
            <button 
              className="header-action-btn header-record-btn"
              onClick={() => setShowRecordingModal(true)}
              title="New Recording"
            >
              <span className="header-action-icon">🎬</span>
              <span className="header-action-text">New Recording</span>
            </button>
            <button 
              className="header-action-btn header-upload-btn"
              onClick={() => setShowDocumentUpload(true)}
              title="Upload Document"
            >
              <span className="header-action-icon">📤</span>
              <span className="header-action-text">Upload Document</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="content-grid">
            {[...Array(6)].map((_, index) => (
              <div key={index} className="content-card skeleton-card">
                <div className="card-thumb skeleton-thumb">
                  <div className="skeleton-shimmer"></div>
                </div>
                <div className="card-body">
                  <div className="skeleton-title"></div>
                  <div className="skeleton-meta">
                    <div className="skeleton-meta-item"></div>
                    <div className="skeleton-meta-item"></div>
                  </div>
                </div>
                <div className="card-actions skeleton-actions">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="skeleton-action-btn"></div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Videos Section */}
            {(activeTab === 'all' || activeTab === 'videos') && (
              <div className="content-section">
                <h3 className="section-heading">Videos</h3>
                {videos.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-icon">🎬</span>
                    <h3>No videos yet</h3>
                    <p>Record your first video to get started!</p>
                  </div>
                ) : (
                  <div className="content-grid">
                    {videos.map((item) => {
              const comments = commentCounts[item.id]
              const isSelected = selectedItems.has(item.id)
              return (
                <div 
                  key={item.id} 
                  className={`content-card ${item.type} ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    if (selectedItems.size > 0) {
                      // If any items are selected, clicking toggles selection
                      handleToggleSelect(item.id)
                    } else {
                      // If no items are selected, clicking navigates
                      navigate(`/view/${item.slug}`)
                    }
                  }}
                >
                  {/* Selection Checkbox */}
                  <div 
                    className="card-checkbox"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleToggleSelect(item.id)
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(item.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                  {/* Card Thumbnail */}
                  <div className={`card-thumb ${item.type}`}>
                    <ContentThumbnail
                      type={item.type}
                      url={item.file_url || null}
                    />
                    <div className="thumb-badge">
                      {getPrivacyIcon(item.privacy_mode)}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="card-body">
                    <h3 className="card-title">{item.title}</h3>
                    
                    <div className="card-meta">
                      <span className="meta-date">{formatDate(item.created_at)}</span>
                      {item.engagement && (
                        <span className="meta-views">
                          👁 {item.engagement.unique_viewers}
                        </span>
                      )}
                      {comments && comments.count > 0 && (
                        <span className="meta-comments">
                          💬 {comments.count}
                        </span>
                      )}
                    </div>

                  </div>

                  {/* Card Actions */}
                  <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => copyToClipboard(getShareUrl(item.slug))}
                      className="card-btn"
                      title="Copy link"
                    >
                      🔗
                    </button>
                    <button
                      onClick={() => handleDownload(item)}
                      className="card-btn"
                      title="Download"
                    >
                      ⬇️
                    </button>
                    {item.type === 'video' && (
                      <button
                        onClick={() => handleEditVideo(item)}
                        className="card-btn edit-video-btn"
                        title="Edit video"
                      >
                        ✂️
                      </button>
                    )}
                    <button
                      onClick={() => handleShowComments(item)}
                      className={`card-btn comment-btn ${comments && comments.count > 0 ? 'has-comments' : ''}`}
                      title={`${comments?.count || 0} ${comments?.count === 1 ? 'comment' : 'comments'}`}
                    >
                      💬
                      {comments && comments.count > 0 && (
                        <span className="comment-count-badge">{comments.count}</span>
                      )}
                    </button>
                    <button
                      onClick={() => setEditingContent(item)}
                      className="card-btn"
                      title="Settings"
                    >
                      ⚙️
                    </button>
                    <button
                      onClick={() => navigate(`/content/${item.id}/analytics`)}
                      className="card-btn"
                      title="Analytics"
                    >
                      📊
                    </button>
                  </div>
                </div>
              )
                  })}
                </div>
              )}
              </div>
            )}

            {/* Documents Section */}
            {(activeTab === 'all' || activeTab === 'documents') && (
              <div className="content-section">
                <h3 className="section-heading">Documents</h3>
                {documents.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-icon">📄</span>
                    <h3>No documents yet</h3>
                    <p>Upload a PDF document to share</p>
                  </div>
                ) : (
                <div className="content-grid">
                  {documents.map((item) => {
                    const comments = commentCounts[item.id]
                    const isSelected = selectedItems.has(item.id)
                    return (
                      <div 
                        key={item.id} 
                        className={`content-card ${item.type} ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          if (selectedItems.size > 0) {
                            // If any items are selected, clicking toggles selection
                            handleToggleSelect(item.id)
                          } else {
                            // If no items are selected, clicking navigates
                            navigate(`/view/${item.slug}`)
                          }
                        }}
                      >
                        {/* Selection Checkbox */}
                        <div 
                          className="card-checkbox"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleToggleSelect(item.id)
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(item.id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                        {/* Card Thumbnail */}
                        <div className={`card-thumb ${item.type}`}>
                          <ContentThumbnail
                            type={item.type}
                            url={item.file_url || null}
                          />
                          <div className="thumb-badge">
                            {getPrivacyIcon(item.privacy_mode)}
                          </div>
                        </div>

                        {/* Card Body */}
                        <div className="card-body">
                          <h3 className="card-title">{item.title}</h3>
                          
                          <div className="card-meta">
                            <span className="meta-date">{formatDate(item.created_at)}</span>
                            {item.engagement && (
                              <span className="meta-views">
                                👁 {item.engagement.unique_viewers}
                              </span>
                            )}
                            {comments && comments.count > 0 && (
                              <span className="meta-comments">
                                💬 {comments.count}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Card Actions */}
                        <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => copyToClipboard(getShareUrl(item.slug))}
                            className="card-btn"
                            title="Copy link"
                          >
                            🔗
                          </button>
                          <button
                            onClick={() => handleDownload(item)}
                            className="card-btn"
                            title="Download"
                          >
                            ⬇️
                          </button>
                          <button
                            onClick={() => handleShowComments(item)}
                            className={`card-btn comment-btn ${comments && comments.count > 0 ? 'has-comments' : ''}`}
                            title={`${comments?.count || 0} ${comments?.count === 1 ? 'comment' : 'comments'}`}
                          >
                            💬
                            {comments && comments.count > 0 && (
                              <span className="comment-count-badge">{comments.count}</span>
                            )}
                          </button>
                          <button
                            onClick={() => setEditingContent(item)}
                            className="card-btn"
                            title="Settings"
                          >
                            ⚙️
                          </button>
                          <button
                            onClick={() => navigate(`/content/${item.id}/analytics`)}
                            className="card-btn"
                            title="Analytics"
                          >
                            📊
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Modals */}
      {showRecordingModal && (
        <RecordingWidget
          onClose={() => setShowRecordingModal(false)}
          onComplete={handleContentCreated}
        />
      )}

      {showDocumentUpload && (
        <DocumentUpload
          onClose={() => setShowDocumentUpload(false)}
          onComplete={handleContentCreated}
        />
      )}

      <NotificationCenter
        isOpen={showNotifications}
        onClose={() => setShowNotifications(false)}
      />

      {editingContent && (
        <EditPermissionsModal
          contentId={editingContent.id}
          currentTitle={editingContent.title}
          currentPrivacyMode={editingContent.privacy_mode}
          onClose={() => setEditingContent(null)}
          onComplete={() => {
            setEditingContent(null)
            fetchContent()
          }}
        />
      )}

      {editingVideo && (
        <VideoEditorModal
          contentId={editingVideo.id}
          contentTitle={editingVideo.title}
          videoUrl={editingVideo.url}
          onClose={handleVideoEditorClose}
          onSaved={handleVideoEditorSaved}
        />
      )}

      {showCommentsModal && selectedContentForComments && (
        <CommentsModal
          contentId={selectedContentForComments.id}
          contentTitle={selectedContentForComments.title}
          contentType={selectedContentForComments.type}
          isOpen={showCommentsModal}
          onClose={() => {
            setShowCommentsModal(false)
            setSelectedContentForComments(null)
          }}
          onCommentUpdate={() => {
            // Refresh comment counts when comments are updated
            if (content.length > 0) {
              const contentIds = content.map((c) => c.id)
              fetchCommentCounts(contentIds)
            }
          }}
        />
      )}
    </div>
  )
}
