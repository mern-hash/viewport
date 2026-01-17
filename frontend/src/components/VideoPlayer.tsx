import { useState, useEffect, useRef, useCallback } from 'react'
import { analyticsService } from '../services/analyticsService'
import { api } from '../services/api'
import { getAnonymousId } from '../utils/anonymousId'
import './VideoPlayer.css'

interface VideoPlayerProps {
  url: string
  contentId: string
  sessionId: string
  privacyMode?: string
}

interface Comment {
  id: string
  text: string
  viewer_name?: string
  display_name: string
  timestamp_seconds?: number
  created_at: string
  resolved?: boolean
  replies?: Comment[]
}

interface ReactionCounts {
  [key: string]: number
}

const MILESTONES = [10, 25, 50, 75, 90, 100]
const PROGRESS_UPDATE_INTERVAL = 5000

const REACTIONS = [
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'love', emoji: '❤️', label: 'Love' },
  { type: 'fire', emoji: '🔥', label: 'Fire' },
  { type: 'clap', emoji: '👏', label: 'Clap' },
  { type: 'think', emoji: '🤔', label: 'Interesting' },
  { type: 'wow', emoji: '😮', label: 'Wow' },
]

export default function VideoPlayer({ url, contentId, sessionId, privacyMode }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [reachedMilestones, setReachedMilestones] = useState<Set<number>>(new Set())
  const lastProgressUpdate = useRef<number>(0)
  const hasStartedRef = useRef(false)
  const durationDetectedRef = useRef(false)

  // Comments & Reactions state
  const [comments, setComments] = useState<Comment[]>([])
  const [reactions, setReactions] = useState<ReactionCounts>({})
  const [totalReactions, setTotalReactions] = useState(0)
  const [reactionTimeline, setReactionTimeline] = useState<any[]>([])
  const [showComments, setShowComments] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [viewerName, setViewerName] = useState('')
  const [commentAtTimestamp, setCommentAtTimestamp] = useState(true)
  const [canComment, setCanComment] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showReactionPicker, setShowReactionPicker] = useState(false)
  const [userReactions, setUserReactions] = useState<Set<string>>(new Set())

  // Load comments and reactions
  useEffect(() => {
    loadComments()
    loadReactions()
    checkCanComment()
  }, [contentId])

  const loadComments = async () => {
    try {
      const response = await api.get(`/comments/content/${contentId}`)
      setComments(response.data)
    } catch (err) {
      console.error('Failed to load comments:', err)
    }
  }

  const loadReactions = async () => {
    try {
      const response = await api.get(`/reactions/content/${contentId}`)
      setReactions(response.data.counts)
      setTotalReactions(response.data.total)
      setReactionTimeline(response.data.timeline)
    } catch (err) {
      console.error('Failed to load reactions:', err)
    }
  }

  const checkCanComment = async () => {
    try {
      const response = await api.get(`/comments/content/${contentId}/can-comment`)
      setCanComment(response.data.canComment)
    } catch (err) {
      setCanComment(false)
    }
  }

  // Try to get duration from video
  const tryGetDuration = useCallback(() => {
    const video = videoRef.current
    if (video && !durationDetectedRef.current) {
      const dur = video.duration
      if (dur && isFinite(dur) && dur > 0 && !isNaN(dur)) {
        setDuration(dur)
        durationDetectedRef.current = true
        return true
      }
    }
    return false
  }, [])

  // Video event handlers
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleTimeUpdate = () => {
      const time = video.currentTime
      setCurrentTime(time)

      const now = Date.now()
      if (now - lastProgressUpdate.current >= PROGRESS_UPDATE_INTERVAL) {
        analyticsService.trackVideoEvent(sessionId, {
          event_type: 'video_progress',
          playhead_seconds: Math.floor(time),
        })
        lastProgressUpdate.current = now
      }

      if (duration > 0) {
        const progress = (time / duration) * 100
        MILESTONES.forEach((milestone) => {
          if (progress >= milestone && !reachedMilestones.has(milestone)) {
            setReachedMilestones((prev) => new Set([...prev, milestone]))
            analyticsService.trackVideoEvent(sessionId, {
              event_type: 'video_milestone_reached',
              playhead_seconds: Math.floor(time),
              milestone,
            })
          }
        })

        if (progress >= 90 && !reachedMilestones.has(100)) {
          setReachedMilestones((prev) => new Set([...prev, 100]))
          analyticsService.trackVideoEvent(sessionId, {
            event_type: 'video_completed',
            playhead_seconds: Math.floor(time),
            milestone: 100,
          })
        }
      }
    }

    const handleLoadedMetadata = () => {
      tryGetDuration()
    }

    const handleLoadedData = () => {
      tryGetDuration()
    }

    const handleCanPlay = () => {
      tryGetDuration()
    }

    const handleDurationChange = () => {
      tryGetDuration()
    }

    const handlePlay = () => {
      setIsPlaying(true)
      if (!hasStartedRef.current) {
        hasStartedRef.current = true
        analyticsService.trackVideoEvent(sessionId, {
          event_type: 'video_play',
          playhead_seconds: 0,
        })
      }
    }

    const handlePause = () => {
      setIsPlaying(false)
      analyticsService.trackVideoEvent(sessionId, {
        event_type: 'video_pause',
        playhead_seconds: Math.floor(video.currentTime),
      })
    }

    const handleSeek = () => {
      analyticsService.trackVideoEvent(sessionId, {
        event_type: 'video_seek',
        playhead_seconds: Math.floor(video.currentTime),
      })
    }

    video.addEventListener('timeupdate', handleTimeUpdate)
    video.addEventListener('loadedmetadata', handleLoadedMetadata)
    video.addEventListener('loadeddata', handleLoadedData)
    video.addEventListener('canplay', handleCanPlay)
    video.addEventListener('durationchange', handleDurationChange)
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('seeked', handleSeek)

    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate)
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
      video.removeEventListener('loadeddata', handleLoadedData)
      video.removeEventListener('canplay', handleCanPlay)
      video.removeEventListener('durationchange', handleDurationChange)
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('seeked', handleSeek)
    }
  }, [sessionId, duration, reachedMilestones, tryGetDuration])

  // Reset duration detection when URL changes
  useEffect(() => {
    durationDetectedRef.current = false
    setDuration(0)
  }, [url])

  // Fallback: poll for duration and try to force it for WebM files
  useEffect(() => {
    if (durationDetectedRef.current) return

    let attempts = 0
    const maxAttempts = 50 // 10 seconds

    const checkInterval = setInterval(() => {
      if (tryGetDuration()) {
        clearInterval(checkInterval)
        return
      }

      attempts++
      const video = videoRef.current
      
      // WebM files often don't have duration until seeked
      // Try seeking to a large value to force the browser to calculate duration
      if (video && attempts === 5 && video.readyState >= 2) {
        const savedTime = video.currentTime
        video.currentTime = 99999999 // Seek to end
        setTimeout(() => {
          if (video) {
            const dur = video.duration
            if (dur && isFinite(dur) && dur > 0 && !isNaN(dur)) {
              setDuration(dur)
              durationDetectedRef.current = true
              video.currentTime = savedTime // Reset to original position
              clearInterval(checkInterval)
            }
          }
        }, 100)
      }

      if (attempts >= maxAttempts) {
        clearInterval(checkInterval)
      }
    }, 200)

    return () => {
      clearInterval(checkInterval)
    }
  }, [tryGetDuration, url])

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (isPlaying) {
      video.pause()
    } else {
      video.play()
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current
    if (!video) return
    const newTime = parseFloat(e.target.value)
    video.currentTime = newTime
    setCurrentTime(newTime)
  }

  const seekToTimestamp = (seconds: number) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = seconds
    setCurrentTime(seconds)
    video.play()
  }

  const formatTime = (seconds: number): string => {
    if (!seconds || !isFinite(seconds) || isNaN(seconds)) return '0:00'
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  // Comment submission
  const handleSubmitComment = async () => {
    if (!newComment.trim() || submitting) return

    setSubmitting(true)
    try {
      const anonymousId = getAnonymousId()
      await api.post('/comments', {
        content_id: contentId,
        session_id: sessionId,
        text: newComment.trim(),
        viewer_name: viewerName.trim() || undefined,
        anonymous_id: anonymousId,
        timestamp_seconds: commentAtTimestamp ? Math.floor(currentTime) : undefined,
      })

      setNewComment('')
      loadComments()
    } catch (err) {
      console.error('Failed to submit comment:', err)
    } finally {
      setSubmitting(false)
    }
  }

  // Reaction handling
  const handleReaction = async (reactionType: string) => {
    try {
      const anonymousId = getAnonymousId()
      const response = await api.post('/reactions', {
        content_id: contentId,
        session_id: sessionId,
        reaction_type: reactionType,
        anonymous_id: anonymousId,
        timestamp_seconds: Math.floor(currentTime),
      })

      if (response.data.action === 'added') {
        setUserReactions((prev) => new Set([...prev, reactionType]))
        setReactions((prev) => ({
          ...prev,
          [reactionType]: (prev[reactionType] || 0) + 1,
        }))
        setTotalReactions((prev) => prev + 1)
      } else {
        setUserReactions((prev) => {
          const next = new Set(prev)
          next.delete(reactionType)
          return next
        })
        setReactions((prev) => ({
          ...prev,
          [reactionType]: Math.max((prev[reactionType] || 0) - 1, 0),
        }))
        setTotalReactions((prev) => Math.max(prev - 1, 0))
      }
    } catch (err) {
      console.error('Failed to add reaction:', err)
    }
    setShowReactionPicker(false)
  }

  // Get comment markers for timeline
  const commentMarkers = comments
    .filter((c) => c.timestamp_seconds !== undefined && c.timestamp_seconds !== null)
    .map((c) => ({
      position: duration > 0 ? (c.timestamp_seconds! / duration) * 100 : 0,
      comment: c,
    }))

  // Get reaction markers for timeline
  const reactionMarkers = reactionTimeline
    .filter((r) => r.timestamp_seconds !== undefined && r.timestamp_seconds !== null)
    .map((r) => ({
      position: duration > 0 ? (r.timestamp_seconds / duration) * 100 : 0,
      reaction: r,
    }))

  return (
    <div className={`video-player-container ${showComments ? 'with-comments' : ''}`}>
      <div className="video-main">
        <div className="video-wrapper">
          <video 
            ref={videoRef} 
            src={url} 
            className="video-element" 
            onClick={togglePlay}
            preload="metadata"
            onLoadedMetadata={() => {
              durationDetectedRef.current = false
              tryGetDuration()
            }}
          />
          
          {/* Play overlay */}
          {!isPlaying && (
            <div className="play-overlay" onClick={togglePlay}>
              <div className="play-button-large">▶</div>
            </div>
          )}
        </div>

        <div className="video-controls">
          <button onClick={togglePlay} className="play-button">
            {isPlaying ? '⏸' : '▶'}
          </button>

          <div className="progress-container">
            <input
              type="range"
              min="0"
              max={duration || 0}
              value={currentTime}
              onChange={handleSeek}
              className="progress-bar"
            />
            
            {/* Comment markers on timeline */}
            {commentMarkers.map((marker, idx) => (
              <div
                key={`comment-${idx}`}
                className="timeline-marker comment-marker"
                style={{ left: `${marker.position}%` }}
                title={`${marker.comment.display_name}: ${marker.comment.text.substring(0, 50)}...`}
                onClick={() => seekToTimestamp(marker.comment.timestamp_seconds!)}
              >
                💬
              </div>
            ))}

            {/* Reaction markers on timeline */}
            {reactionMarkers.slice(0, 20).map((marker, idx) => (
              <div
                key={`reaction-${idx}`}
                className="timeline-marker reaction-marker"
                style={{ left: `${marker.position}%` }}
              >
                {REACTIONS.find((r) => r.type === marker.reaction.reaction_type)?.emoji || '👍'}
              </div>
            ))}
          </div>

          <span className="time-display">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        {/* Reaction bar */}
        <div className="reaction-bar">
          <div className="reaction-summary">
            {totalReactions > 0 && (
              <span className="total-reactions">
                {Object.entries(reactions)
                  .filter(([_, count]) => count > 0)
                  .slice(0, 3)
                  .map(([type]) => REACTIONS.find((r) => r.type === type)?.emoji)
                  .join('')}
                <span className="count">{totalReactions}</span>
              </span>
            )}
          </div>

          <div className="reaction-actions">
            <div className="reaction-picker-container">
              <button
                className="reaction-trigger"
                onClick={() => setShowReactionPicker(!showReactionPicker)}
              >
                😀 React
              </button>

              {showReactionPicker && (
                <div className="reaction-picker">
                  {REACTIONS.map((reaction) => (
                    <button
                      key={reaction.type}
                      className={`reaction-option ${userReactions.has(reaction.type) ? 'selected' : ''}`}
                      onClick={() => handleReaction(reaction.type)}
                      title={reaction.label}
                    >
                      <span className="emoji">{reaction.emoji}</span>
                      {reactions[reaction.type] > 0 && (
                        <span className="count">{reactions[reaction.type]}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {canComment && (
              <button
                className="comment-toggle"
                onClick={() => setShowComments(!showComments)}
              >
                💬 {comments.length > 0 ? comments.length : ''} Comments
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Comments Panel */}
      {showComments && canComment && (
        <div className="comments-panel">
          <div className="comments-header">
            <h3>💬 Comments ({comments.length})</h3>
            <button className="close-comments" onClick={() => setShowComments(false)}>✕</button>
          </div>

          <div className="comment-input-section">
            <input
              type="text"
              placeholder="Your name (optional)"
              value={viewerName}
              onChange={(e) => setViewerName(e.target.value)}
              className="name-input"
            />
            <textarea
              placeholder="Add a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="comment-textarea"
              rows={3}
            />
            <div className="comment-options">
              <label className="timestamp-toggle">
                <input
                  type="checkbox"
                  checked={commentAtTimestamp}
                  onChange={(e) => setCommentAtTimestamp(e.target.checked)}
                />
                Add at {formatTime(currentTime)}
              </label>
              <button
                className="submit-comment"
                onClick={handleSubmitComment}
                disabled={!newComment.trim() || submitting}
              >
                {submitting ? '...' : 'Post'}
              </button>
            </div>
          </div>

          <div className="comments-list">
            {comments.length === 0 ? (
              <div className="no-comments">
                <span>💬</span>
                <p>No comments yet. Be the first!</p>
              </div>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className={`comment-item ${comment.resolved ? 'resolved' : ''}`}>
                  <div className="comment-header">
                    <span className="comment-author">{comment.display_name}</span>
                    {comment.timestamp_seconds !== undefined && comment.timestamp_seconds !== null && (
                      <button
                        className="comment-timestamp"
                        onClick={() => seekToTimestamp(comment.timestamp_seconds!)}
                      >
                        ⏱️ {formatTime(comment.timestamp_seconds)}
                      </button>
                    )}
                  </div>
                  <p className="comment-text">{comment.text}</p>
                  <span className="comment-date">
                    {new Date(comment.created_at).toLocaleDateString()}
                  </span>

                  {/* Replies */}
                  {comment.replies && comment.replies.length > 0 && (
                    <div className="comment-replies">
                      {comment.replies.map((reply) => (
                        <div key={reply.id} className="reply-item">
                          <span className="reply-author">{reply.display_name}</span>
                          <p className="reply-text">{reply.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
