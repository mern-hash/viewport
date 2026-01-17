import { useState, useEffect } from 'react'
import { api } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { getAnonymousId } from '../utils/anonymousId'
import './CommentsModal.css'

interface Comment {
  id: string
  viewer_name: string
  text: string
  selected_text?: string
  page_number?: number
  timestamp_seconds?: number
  created_at: string
  is_resolved?: boolean
  parent_comment_id?: string
  replies?: Comment[]
}

interface CommentsModalProps {
  contentId: string
  contentTitle: string
  contentType: 'video' | 'document'
  isOpen: boolean
  onClose: () => void
  onCommentUpdate?: () => void
}

export default function CommentsModal({
  contentId,
  contentTitle,
  contentType,
  isOpen,
  onClose,
  onCommentUpdate,
}: CommentsModalProps) {
  const { user } = useAuth()
  const [comments, setComments] = useState<Comment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replyName, setReplyName] = useState('')
  const [submittingReply, setSubmittingReply] = useState(false)

  useEffect(() => {
    if (isOpen && contentId) {
      fetchComments()
    }
  }, [isOpen, contentId])

  const fetchComments = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await api.get(`/comments/content/${contentId}`)
      
      // Organize comments: separate parent comments and replies
      const allComments = response.data || []
      const parentComments = allComments.filter((c: Comment) => !c.parent_comment_id)
      const replies = allComments.filter((c: Comment) => c.parent_comment_id)
      
      // Attach replies to their parent comments
      const commentsWithReplies = parentComments.map((comment: Comment) => ({
        ...comment,
        replies: replies.filter((r: Comment) => r.parent_comment_id === comment.id),
      }))
      
      setComments(commentsWithReplies)
    } catch (err: any) {
      console.error('Failed to fetch comments:', err)
      setError(err.message || 'Failed to load comments')
    } finally {
      setLoading(false)
    }
  }

  const handleResolveComment = async (commentId: string, resolved: boolean) => {
    try {
      await api.patch(`/comments/${commentId}/resolve`, { resolved })
      fetchComments()
      onCommentUpdate?.()
    } catch (err: any) {
      console.error('Failed to update comment status:', err)
    }
  }

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm('Are you sure you want to delete this comment?')) {
      return
    }
    
    try {
      await api.delete(`/comments/${commentId}`)
      fetchComments()
      onCommentUpdate?.()
    } catch (err: any) {
      console.error('Failed to delete comment:', err)
    }
  }

  const handleReplySubmit = async (parentCommentId: string) => {
    if (!replyText.trim()) {
      return
    }

    try {
      setSubmittingReply(true)
      const anonymousId = getAnonymousId()
      
      await api.post('/comments', {
        content_id: contentId,
        parent_id: parentCommentId,
        text: replyText.trim(),
        viewer_name: replyName.trim() || user?.email?.split('@')[0] || undefined,
        anonymous_id: anonymousId,
      })

      // Reset reply form
      setReplyText('')
      setReplyName('')
      setReplyingTo(null)
      
      // Refresh comments
      fetchComments()
      onCommentUpdate?.()
    } catch (err: any) {
      console.error('Failed to submit reply:', err)
      setError(err.response?.data?.error || 'Failed to submit reply')
    } finally {
      setSubmittingReply(false)
    }
  }

  const handleReplyCancel = () => {
    setReplyingTo(null)
    setReplyText('')
    setReplyName('')
  }

  if (!isOpen) return null

  return (
    <div className="comments-modal-overlay" onClick={onClose}>
      <div className="comments-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="comments-modal-header">
          <div>
            <h2>Comments</h2>
            <p className="comments-modal-subtitle">{contentTitle}</p>
          </div>
          <button className="comments-modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="comments-modal-body">
          {loading ? (
            <div className="comments-loading">
              <div className="spinner"></div>
              <p>Loading comments...</p>
            </div>
          ) : error ? (
            <div className="comments-error">
              <p>{error}</p>
              <button onClick={fetchComments}>Retry</button>
            </div>
          ) : comments.length === 0 ? (
            <div className="comments-empty">
              <span className="comments-empty-icon">💬</span>
              <p>No comments yet</p>
            </div>
          ) : (
            <div className="comments-list">
              {comments.map((comment) => (
                <div
                  key={comment.id}
                  className={`comment-item ${comment.is_resolved ? 'resolved' : ''}`}
                >
                  <div className="comment-header">
                    <div className="comment-author-info">
                      <span className="comment-author-avatar">
                        {comment.viewer_name?.[0]?.toUpperCase() || '?'}
                      </span>
                      <div>
                        <span className="comment-author-name">{comment.viewer_name || 'Anonymous'}</span>
                        <span className="comment-time">
                          {new Date(comment.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <div className="comment-actions">
                      <button
                        className="comment-action-btn reply-btn"
                        onClick={() => {
                          setReplyingTo(replyingTo === comment.id ? null : comment.id)
                          if (replyingTo !== comment.id) {
                            setReplyText('')
                            setReplyName('')
                          }
                        }}
                        title="Reply to comment"
                      >
                        💬 Reply
                      </button>
                      {comment.is_resolved ? (
                        <button
                          className="comment-action-btn resolve-btn"
                          onClick={() => handleResolveComment(comment.id, false)}
                          title="Re-open comment"
                        >
                          ✓ Resolved
                        </button>
                      ) : (
                        <button
                          className="comment-action-btn resolve-btn"
                          onClick={() => handleResolveComment(comment.id, true)}
                          title="Mark as resolved"
                        >
                          Mark Resolved
                        </button>
                      )}
                      <button
                        className="comment-action-btn delete-btn"
                        onClick={() => handleDeleteComment(comment.id)}
                        title="Delete comment"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>

                  {comment.selected_text && (
                    <div className="comment-quote">
                      <span className="quote-icon">"</span>
                      {comment.selected_text}
                    </div>
                  )}

                  <div className="comment-text">{comment.text}</div>

                  {comment.page_number && (
                    <div className="comment-location">
                      Page {comment.page_number}
                    </div>
                  )}

                  {comment.timestamp_seconds !== undefined && (
                    <div className="comment-location">
                      {Math.floor(comment.timestamp_seconds / 60)}:
                      {String(Math.floor(comment.timestamp_seconds % 60)).padStart(2, '0')}
                    </div>
                  )}

                  {replyingTo === comment.id && (
                    <div className="reply-form">
                      <div className="reply-form-inputs">
                        <input
                          type="text"
                          placeholder="Your name (optional)"
                          value={replyName}
                          onChange={(e) => setReplyName(e.target.value)}
                          className="reply-name-input"
                        />
                        <textarea
                          placeholder="Write a reply..."
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          className="reply-text-input"
                          rows={3}
                        />
                      </div>
                      <div className="reply-form-actions">
                        <button
                          className="reply-cancel-btn"
                          onClick={handleReplyCancel}
                          disabled={submittingReply}
                        >
                          Cancel
                        </button>
                        <button
                          className="reply-submit-btn"
                          onClick={() => handleReplySubmit(comment.id)}
                          disabled={!replyText.trim() || submittingReply}
                        >
                          {submittingReply ? 'Submitting...' : 'Reply'}
                        </button>
                      </div>
                    </div>
                  )}

                  {comment.replies && comment.replies.length > 0 && (
                    <div className="comment-replies">
                      {comment.replies.map((reply) => (
                        <div key={reply.id} className="reply-item">
                          <div className="reply-header">
                            <span className="reply-author-avatar">
                              {reply.viewer_name?.[0]?.toUpperCase() || '?'}
                            </span>
                            <span className="reply-author-name">{reply.viewer_name || 'Anonymous'}</span>
                            <span className="reply-time">
                              {new Date(reply.created_at).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </div>
                          <div className="reply-text">{reply.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
