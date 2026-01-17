import { useState, useRef, useEffect, useCallback } from 'react'
import './VideoEditor.css'

interface VideoEditorProps {
  videoBlob: Blob
  onSave: (editedBlob: Blob, duration: number) => void
  onCancel: () => void
  formatTime: (seconds: number) => string
}

export default function VideoEditor({ videoBlob, onSave, onCancel, formatTime }: VideoEditorProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const timelineRef = useRef<HTMLDivElement>(null)
  const [videoUrl, setVideoUrl] = useState<string>('')
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [trimStart, setTrimStart] = useState(0)
  const [trimEnd, setTrimEnd] = useState(0)
  const [isDragging, setIsDragging] = useState<'start' | 'end' | 'playhead' | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [thumbnails, setThumbnails] = useState<string[]>([])

  // Create video URL
  useEffect(() => {
    const url = URL.createObjectURL(videoBlob)
    setVideoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [videoBlob])

  // Generate thumbnails for timeline
  useEffect(() => {
    if (!videoUrl || duration === 0) return

    const generateThumbnails = async () => {
      const video = document.createElement('video')
      video.src = videoUrl
      video.muted = true

      await new Promise((resolve) => {
        video.onloadedmetadata = resolve
      })

      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      canvas.width = 80
      canvas.height = 45

      const numThumbnails = Math.min(10, Math.ceil(duration / 5))
      const interval = duration / numThumbnails
      const thumbs: string[] = []

      for (let i = 0; i < numThumbnails; i++) {
        video.currentTime = i * interval
        await new Promise((resolve) => {
          video.onseeked = resolve
        })
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        thumbs.push(canvas.toDataURL('image/jpeg', 0.5))
      }

      setThumbnails(thumbs)
    }

    generateThumbnails()
  }, [videoUrl, duration])

  // Handle video metadata
  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (video) {
      setDuration(video.duration)
      setTrimEnd(video.duration)
    }
  }

  // Update current time
  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (video) {
      setCurrentTime(video.currentTime)
      
      // Stop at trim end
      if (video.currentTime >= trimEnd) {
        video.pause()
        setIsPlaying(false)
        video.currentTime = trimStart
      }
    }
  }

  // Play/Pause
  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return

    if (isPlaying) {
      video.pause()
    } else {
      // Start from trim start if before it
      if (video.currentTime < trimStart || video.currentTime >= trimEnd) {
        video.currentTime = trimStart
      }
      video.play()
    }
    setIsPlaying(!isPlaying)
  }

  // Play trimmed portion only
  const playTrimmed = () => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = trimStart
    video.play()
    setIsPlaying(true)
  }

  // Seek to position
  const seekTo = (time: number) => {
    const video = videoRef.current
    if (video) {
      video.currentTime = Math.max(0, Math.min(duration, time))
      setCurrentTime(video.currentTime)
    }
  }

  // Handle timeline click
  const handleTimelineClick = (e: React.MouseEvent) => {
    if (isDragging) return
    const timeline = timelineRef.current
    if (!timeline) return

    const rect = timeline.getBoundingClientRect()
    const x = e.clientX - rect.left
    const percent = x / rect.width
    const time = percent * duration
    seekTo(time)
  }

  // Handle drag start
  const handleDragStart = (type: 'start' | 'end' | 'playhead') => (e: React.MouseEvent) => {
    e.stopPropagation()
    setIsDragging(type)
  }

  // Handle drag
  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      const timeline = timelineRef.current
      if (!timeline) return

      const rect = timeline.getBoundingClientRect()
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
      const percent = x / rect.width
      const time = percent * duration

      if (isDragging === 'start') {
        setTrimStart(Math.min(time, trimEnd - 1))
      } else if (isDragging === 'end') {
        setTrimEnd(Math.max(time, trimStart + 1))
      } else if (isDragging === 'playhead') {
        seekTo(time)
      }
    }

    const handleMouseUp = () => {
      setIsDragging(null)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging, duration, trimStart, trimEnd])

  // Export trimmed video
  const handleExport = async () => {
    setIsExporting(true)
    setExportProgress(0)

    try {
      const video = document.createElement('video')
      video.src = videoUrl
      video.muted = false

      await new Promise((resolve) => {
        video.onloadedmetadata = resolve
      })

      // Create canvas for video frames
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth || 1920
      canvas.height = video.videoHeight || 1080
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Could not get canvas context')

      // Create media stream from canvas
      const canvasStream = canvas.captureStream(30)
      
      // Get audio from original video
      const audioCtx = new AudioContext()
      const source = audioCtx.createMediaElementSource(video)
      const destination = audioCtx.createMediaStreamDestination()
      source.connect(destination)
      source.connect(audioCtx.destination)

      // Combine video and audio streams
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...destination.stream.getAudioTracks(),
      ])

      // Setup MediaRecorder
      let mimeType = 'video/webm;codecs=vp9'
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm;codecs=vp8'
      }

      const mediaRecorder = new MediaRecorder(combinedStream, { mimeType })
      const chunks: Blob[] = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data)
        }
      }

      const exportPromise = new Promise<Blob>((resolve, reject) => {
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' })
          resolve(blob)
        }
        mediaRecorder.onerror = reject
      })

      // Set video to trim start
      video.currentTime = trimStart
      await new Promise((resolve) => {
        video.onseeked = resolve
      })

      // Start recording
      mediaRecorder.start(100)
      video.play()

      // Draw frames and track progress
      const trimDuration = trimEnd - trimStart
      const drawFrame = () => {
        if (video.currentTime >= trimEnd || video.paused) {
          video.pause()
          mediaRecorder.stop()
          return
        }

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const progress = ((video.currentTime - trimStart) / trimDuration) * 100
        setExportProgress(Math.min(progress, 99))
        requestAnimationFrame(drawFrame)
      }

      drawFrame()

      const exportedBlob = await exportPromise
      setExportProgress(100)

      // Cleanup
      audioCtx.close()

      // Calculate new duration
      const newDuration = trimEnd - trimStart

      onSave(exportedBlob, newDuration)
    } catch (error) {
      console.error('Export failed:', error)
      // Fallback: just save the original if export fails
      onSave(videoBlob, trimEnd - trimStart)
    } finally {
      setIsExporting(false)
    }
  }

  // Quick trim presets
  const trimFromStart = (seconds: number) => {
    setTrimStart(Math.min(trimStart + seconds, trimEnd - 1))
  }

  const trimFromEnd = (seconds: number) => {
    setTrimEnd(Math.max(trimEnd - seconds, trimStart + 1))
  }

  const resetTrim = () => {
    setTrimStart(0)
    setTrimEnd(duration)
  }

  const trimmedDuration = trimEnd - trimStart

  return (
    <div className="video-editor">
      <div className="editor-header">
        <h3>✂️ Edit Recording</h3>
        <p>Trim your video by dragging the handles or using quick trim buttons</p>
      </div>

      {/* Video Preview */}
      <div className="editor-preview">
        <video
          ref={videoRef}
          src={videoUrl}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onClick={togglePlay}
        />
        {!isPlaying && (
          <div className="play-overlay" onClick={togglePlay}>
            <div className="play-btn">▶</div>
          </div>
        )}
      </div>

      {/* Timeline */}
      <div className="editor-timeline-container">
        <div 
          className="editor-timeline" 
          ref={timelineRef}
          onClick={handleTimelineClick}
        >
          {/* Thumbnails */}
          <div className="timeline-thumbnails">
            {thumbnails.map((thumb, idx) => (
              <img key={idx} src={thumb} alt="" />
            ))}
          </div>

          {/* Trim overlay (grayed out areas) */}
          <div 
            className="trim-overlay trim-start-overlay"
            style={{ width: `${(trimStart / duration) * 100}%` }}
          />
          <div 
            className="trim-overlay trim-end-overlay"
            style={{ width: `${((duration - trimEnd) / duration) * 100}%` }}
          />

          {/* Trim handles */}
          <div 
            className="trim-handle trim-start-handle"
            style={{ left: `${(trimStart / duration) * 100}%` }}
            onMouseDown={handleDragStart('start')}
          >
            <div className="handle-bar" />
            <span className="handle-time">{formatTime(trimStart)}</span>
          </div>
          <div 
            className="trim-handle trim-end-handle"
            style={{ left: `${(trimEnd / duration) * 100}%` }}
            onMouseDown={handleDragStart('end')}
          >
            <div className="handle-bar" />
            <span className="handle-time">{formatTime(trimEnd)}</span>
          </div>

          {/* Playhead */}
          <div 
            className="playhead"
            style={{ left: `${(currentTime / duration) * 100}%` }}
            onMouseDown={handleDragStart('playhead')}
          >
            <div className="playhead-line" />
            <div className="playhead-time">{formatTime(currentTime)}</div>
          </div>
        </div>

        {/* Time labels */}
        <div className="timeline-labels">
          <span>0:00</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="editor-controls">
        <div className="control-group">
          <button className="control-btn" onClick={togglePlay}>
            {isPlaying ? '⏸️' : '▶️'}
          </button>
          <button className="control-btn" onClick={playTrimmed} title="Play trimmed portion">
            🔄 Play Selection
          </button>
        </div>

        <div className="trim-info">
          <span className="trim-badge">
            ✂️ {formatTime(trimmedDuration)} selected
          </span>
          <span className="original-badge">
            Original: {formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Quick Trim Buttons */}
      <div className="quick-trim">
        <div className="quick-trim-group">
          <span className="trim-label">Trim Start:</span>
          <button onClick={() => trimFromStart(1)}>+1s</button>
          <button onClick={() => trimFromStart(5)}>+5s</button>
          <button onClick={() => trimFromStart(-1)}>-1s</button>
          <button onClick={() => trimFromStart(-5)}>-5s</button>
        </div>
        <div className="quick-trim-group">
          <span className="trim-label">Trim End:</span>
          <button onClick={() => trimFromEnd(1)}>-1s</button>
          <button onClick={() => trimFromEnd(5)}>-5s</button>
          <button onClick={() => trimFromEnd(-1)}>+1s</button>
          <button onClick={() => trimFromEnd(-5)}>+5s</button>
        </div>
        <button className="reset-btn" onClick={resetTrim}>
          ↩️ Reset
        </button>
      </div>

      {/* Export Progress */}
      {isExporting && (
        <div className="export-progress">
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${exportProgress}%` }} />
          </div>
          <span>Exporting... {Math.round(exportProgress)}%</span>
        </div>
      )}

      {/* Actions */}
      <div className="editor-actions">
        <button className="cancel-btn" onClick={onCancel} disabled={isExporting}>
          ← Back to Preview
        </button>
        <button 
          className="save-btn" 
          onClick={handleExport}
          disabled={isExporting}
        >
          {trimStart === 0 && trimEnd === duration 
            ? '✓ Keep Original' 
            : `✂️ Save Trimmed (${formatTime(trimmedDuration)})`}
        </button>
      </div>
    </div>
  )
}
