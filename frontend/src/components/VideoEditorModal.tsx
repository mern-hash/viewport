import { useState, useRef, useEffect, useCallback, memo } from 'react'
import { api } from '../services/api'
import { uploadVideo } from '../services/uploadService'
import './VideoEditorModal.css'

interface VideoEditorModalProps {
  contentId: string
  contentTitle: string
  videoUrl: string
  onClose: () => void
  onSaved: () => void
}

// Memoize to prevent re-renders from parent
const VideoEditorModal = memo(function VideoEditorModal({ 
  contentId, 
  contentTitle, 
  videoUrl, 
  onClose, 
  onSaved 
}: VideoEditorModalProps) {
  // Lock body scroll when modal is open
  useEffect(() => {
    const originalStyle = window.getComputedStyle(document.body).overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalStyle
    }
  }, [])

  // Reset state when videoUrl changes
  useEffect(() => {
    console.log('[VideoEditor] Modal opened with:', {
      contentId,
      contentTitle,
      videoUrl,
      hasVideoUrl: !!videoUrl
    })
    
    if (!videoUrl) {
      console.error('[VideoEditor] No videoUrl provided!')
      setVideoError(true)
      return
    }
    
    // Reset video state when URL changes
    setVideoLoaded(false)
    setVideoError(false)
    setVideoCanPlay(false)
    setDuration(0)
    setCurrentTime(0)
    setTrimStart(0)
    setTrimEnd(0)
    setSegments([])
    setIsPlaying(false)
    
    // Force video element to reload
    const video = videoRef.current
    if (video) {
      video.load()
    }
  }, [contentId, videoUrl])
  
  const videoRef = useRef<HTMLVideoElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [trimStart, setTrimStart] = useState(0)
  const [trimEnd, setTrimEnd] = useState(0)
  const [isDragging, setIsDragging] = useState<'start' | 'end' | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [saveMode, setSaveMode] = useState<'replace' | 'new'>('replace')
  const [newTitle, setNewTitle] = useState(`${contentTitle} (edited)`)
  const [error, setError] = useState('')
  const [videoLoaded, setVideoLoaded] = useState(false)
  const [videoError, setVideoError] = useState(false)
  const [videoCanPlay, setVideoCanPlay] = useState(false) // Track if video can play (even without duration)
  
  // Log when videoCanPlay changes
  useEffect(() => {
    console.log('[VideoEditor] videoCanPlay state:', videoCanPlay)
  }, [videoCanPlay])
  
  // Multiple cuts support
  interface Segment {
    id: string
    start: number
    end: number
    keep: boolean // true = keep this segment, false = remove
  }
  const [segments, setSegments] = useState<Segment[]>([])
  const [editMode, setEditMode] = useState<'simple' | 'advanced'>('simple') // simple = single trim, advanced = multiple cuts
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null)
  const [isDraggingSegment, setIsDraggingSegment] = useState<{ segmentId: string; edge: 'start' | 'end' } | null>(null)
  
  // Timeline thumbnails
  const [thumbnails, setThumbnails] = useState<string[]>([])
  const [thumbnailsLoading, setThumbnailsLoading] = useState(false)
  const thumbnailCanvasRef = useRef<HTMLCanvasElement>(null)
  const thumbnailVideoRef = useRef<HTMLVideoElement>(null)
  

  // Format time helper
  const formatTime = useCallback((seconds: number): string => {
    if (!seconds || !isFinite(seconds) || isNaN(seconds)) return '0:00'
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }, [])

  // Generate timeline thumbnails
  const generateThumbnails = useCallback(async () => {
    if (!videoLoaded || !duration || thumbnailsLoading || thumbnails.length > 0) return
    
    setThumbnailsLoading(true)
    console.log('[VideoEditor] Generating thumbnails...')
    
    try {
      // Create a hidden video element for thumbnail extraction
      const video = document.createElement('video')
      video.crossOrigin = 'anonymous'
      video.preload = 'metadata'
      video.muted = true
      video.src = videoUrl
      
      // Wait for video to be ready
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve()
        video.onerror = () => reject(new Error('Failed to load video for thumbnails'))
        setTimeout(() => reject(new Error('Thumbnail video load timeout')), 10000)
      })
      
      // Create canvas for frame extraction
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Could not get canvas context')
      
      // Calculate thumbnail dimensions (maintain aspect ratio)
      const aspectRatio = video.videoWidth / video.videoHeight
      const thumbHeight = 60
      const thumbWidth = Math.round(thumbHeight * aspectRatio)
      canvas.width = thumbWidth
      canvas.height = thumbHeight
      
      // Generate ~20 thumbnails across the video duration
      const numThumbnails = Math.min(20, Math.max(10, Math.floor(duration / 3)))
      const interval = duration / numThumbnails
      const newThumbnails: string[] = []
      
      for (let i = 0; i < numThumbnails; i++) {
        const time = i * interval
        
        // Seek to time
        video.currentTime = time
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve()
          setTimeout(resolve, 500) // Fallback timeout
        })
        
        // Draw frame to canvas
        ctx.drawImage(video, 0, 0, thumbWidth, thumbHeight)
        
        // Convert to data URL
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6)
        newThumbnails.push(dataUrl)
      }
      
      setThumbnails(newThumbnails)
      console.log('[VideoEditor] Generated', newThumbnails.length, 'thumbnails')
      
      // Clean up
      video.src = ''
      video.load()
    } catch (error) {
      console.error('[VideoEditor] Failed to generate thumbnails:', error)
      // Don't block the UI if thumbnails fail
    } finally {
      setThumbnailsLoading(false)
    }
  }, [videoLoaded, duration, videoUrl, thumbnailsLoading, thumbnails.length])

  // Generate thumbnails when video is loaded
  useEffect(() => {
    if (videoLoaded && duration > 0 && thumbnails.length === 0) {
      generateThumbnails()
    }
  }, [videoLoaded, duration, thumbnails.length, generateThumbnails])

  // Try to get duration from video
  const tryGetDuration = useCallback(() => {
    const video = videoRef.current
    if (video && !videoLoaded) {
      const dur = video.duration
      console.log('[VideoEditor] Checking duration:', dur, 'readyState:', video.readyState)
      if (dur && isFinite(dur) && dur > 0) {
        console.log('[VideoEditor] Duration detected:', dur)
        setDuration(dur)
        setTrimEnd(dur)
        // Initialize with single segment covering entire video
        setSegments([{ id: '1', start: 0, end: dur, keep: true }])
        setVideoLoaded(true)
        setVideoError(false)
        return true
      }
    }
    return false
  }, [videoLoaded])

  // Handle video can play
  const handleCanPlay = () => {
    console.log('[VideoEditor] Setting videoCanPlay to true')
    setVideoCanPlay(true) // Mark video as playable even if duration not yet available
    tryGetDuration()
  }

  // Also check on loadedmetadata
  const handleLoadedMetadata = () => {
    tryGetDuration()
  }

  // Duration change (for webm files that report duration late)
  const handleDurationChange = () => {
    tryGetDuration()
  }

  // Handle video error
  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = e.currentTarget
    const error = video.error
    console.error('[VideoEditor] Video error:', {
      error,
      errorCode: error?.code,
      errorMessage: error?.message,
      networkState: video.networkState,
      readyState: video.readyState,
      src: video.src,
      videoUrl
    })
    setVideoError(true)
    setVideoLoaded(false)
  }

  // Fallback: poll for duration and try to force it for WebM files
  useEffect(() => {
    if (videoLoaded || videoError) return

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
      if (video && attempts === 5) {
        console.log('[VideoEditor] Attempting to seek to end for duration detection')
        video.currentTime = 99999999 // Seek to end
      }

      // After seek, try to get duration from seeked position
      if (video && attempts === 8) {
        const dur = video.duration
        if (dur && isFinite(dur) && dur > 0) {
          console.log('[VideoEditor] Got duration after seek:', dur)
          setDuration(dur)
          setTrimEnd(dur)
          setVideoLoaded(true)
          video.currentTime = 0 // Reset to start
          clearInterval(checkInterval)
        }
      }

      if (attempts >= maxAttempts && !videoLoaded) {
        clearInterval(checkInterval)
        console.error('[VideoEditor] Failed to get video duration after all attempts')
        setVideoError(true)
      }
    }, 200)

    return () => {
      clearInterval(checkInterval)
    }
  }, [videoLoaded, videoError, tryGetDuration])

  // Time update - throttled to reduce re-renders
  const lastTimeUpdateRef = useRef(0)
  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (video) {
      // Throttle updates to max 4 per second to prevent excessive re-renders
      const now = Date.now()
      if (now - lastTimeUpdateRef.current > 250) {
        lastTimeUpdateRef.current = now
        setCurrentTime(video.currentTime)
      }
      // Stop at trim end (always check this)
      if (video.currentTime >= trimEnd && isPlaying) {
        video.pause()
        video.currentTime = trimStart
        setIsPlaying(false)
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
      if (video.currentTime < trimStart || video.currentTime >= trimEnd) {
        video.currentTime = trimStart
      }
      video.play()
    }
    setIsPlaying(!isPlaying)
  }

  // Seek
  const seekTo = (time: number) => {
    const video = videoRef.current
    if (video && isFinite(time)) {
      video.currentTime = Math.max(0, Math.min(duration, time))
    }
  }

  // Handle progress bar click
  const handleProgressClick = (e: React.MouseEvent) => {
    if (!progressRef.current || !duration) return
    const rect = progressRef.current.getBoundingClientRect()
    const percent = (e.clientX - rect.left) / rect.width
    seekTo(percent * duration)
  }

  // Handle trim drag
  const handleTrimDrag = useCallback((e: MouseEvent) => {
    if (!isDragging || !progressRef.current || !duration) return
    
    const rect = progressRef.current.getBoundingClientRect()
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const time = percent * duration

    if (isDragging === 'start') {
      setTrimStart(Math.min(time, trimEnd - 1))
    } else {
      setTrimEnd(Math.max(time, trimStart + 1))
    }
  }, [isDragging, duration, trimStart, trimEnd])

  const handleTrimDragEnd = useCallback(() => {
    setIsDragging(null)
  }, [])

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleTrimDrag)
      window.addEventListener('mouseup', handleTrimDragEnd)
      return () => {
        window.removeEventListener('mousemove', handleTrimDrag)
        window.removeEventListener('mouseup', handleTrimDragEnd)
      }
    }
  }, [isDragging, handleTrimDrag, handleTrimDragEnd])

  // Quick trim
  const adjustTrimStart = (delta: number) => {
    setTrimStart(Math.max(0, Math.min(trimStart + delta, trimEnd - 1)))
  }

  const adjustTrimEnd = (delta: number) => {
    setTrimEnd(Math.max(trimStart + 1, Math.min(trimEnd + delta, duration)))
  }

  const resetTrim = () => {
    setTrimStart(0)
    setTrimEnd(duration)
    setSegments([{ id: '1', start: 0, end: duration, keep: true }])
  }

  // Initialize segments when switching to advanced mode or when duration changes
  useEffect(() => {
    if (videoLoaded && duration > 0) {
      if (editMode === 'advanced') {
        setSegments(prev => {
          // Only initialize if empty
          if (prev.length === 0) {
            return [{ id: '1', start: 0, end: duration, keep: true }]
          }
          // Update last segment end if duration changed
          const sorted = [...prev].sort((a, b) => a.start - b.start)
          const last = sorted[sorted.length - 1]
          if (last && last.end !== duration) {
            return prev.map(seg => 
              seg.id === last.id ? { ...seg, end: duration } : seg
            )
          }
          return prev
        })
      }
    }
  }, [editMode, duration, videoLoaded])

  // Multiple cuts functions
  const addCutPoint = () => {
    if (!videoLoaded || currentTime <= 0.5 || currentTime >= duration - 0.5) return
    
    // Find which segment contains the current time
    const sortedSegments = [...segments].sort((a, b) => a.start - b.start)
    const segmentIndex = sortedSegments.findIndex(seg => currentTime > seg.start + 0.5 && currentTime < seg.end - 0.5)
    
    if (segmentIndex === -1) return
    
    const segment = sortedSegments[segmentIndex]
    const newSegments = [...sortedSegments]
    
    // Split the segment at currentTime
    const newSegment1: Segment = {
      id: `${Date.now()}-1`,
      start: segment.start,
      end: currentTime,
      keep: segment.keep
    }
    const newSegment2: Segment = {
      id: `${Date.now()}-2`,
      start: currentTime,
      end: segment.end,
      keep: true // New segment defaults to keep
    }
    
    newSegments.splice(segmentIndex, 1, newSegment1, newSegment2)
    setSegments(newSegments)
    setSelectedSegmentId(newSegment2.id)
  }

  const mergeSegmentWithNext = (segmentId: string) => {
    const sortedSegments = [...segments].sort((a, b) => a.start - b.start)
    const index = sortedSegments.findIndex(s => s.id === segmentId)
    if (index === -1 || index >= sortedSegments.length - 1) return
    
    const currentSeg = sortedSegments[index]
    const nextSeg = sortedSegments[index + 1]
    
    const mergedSegment: Segment = {
      id: currentSeg.id,
      start: currentSeg.start,
      end: nextSeg.end,
      keep: currentSeg.keep || nextSeg.keep
    }
    
    const newSegments = sortedSegments.filter(s => s.id !== nextSeg.id)
    const mergeIndex = newSegments.findIndex(s => s.id === currentSeg.id)
    newSegments[mergeIndex] = mergedSegment
    setSegments(newSegments)
  }

  const toggleSegmentKeep = (segmentId: string) => {
    setSegments(segments.map(seg => 
      seg.id === segmentId ? { ...seg, keep: !seg.keep } : seg
    ))
  }

  const getTotalKeptDuration = () => {
    return segments
      .filter(seg => seg.keep)
      .reduce((sum, seg) => sum + (seg.end - seg.start), 0)
  }

  // Seek to segment start when selected
  const selectSegment = (segmentId: string) => {
    setSelectedSegmentId(segmentId)
    const segment = segments.find(s => s.id === segmentId)
    if (segment && videoRef.current) {
      videoRef.current.currentTime = segment.start
    }
  }

  // Handle segment edge dragging (for independent selections)
  const handleSegmentEdgeDrag = useCallback((e: MouseEvent) => {
    if (!isDraggingSegment || !progressRef.current || !duration) return
    
    const rect = progressRef.current.getBoundingClientRect()
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const time = percent * duration
    
    const segmentIndex = segments.findIndex(s => s.id === isDraggingSegment.segmentId)
    if (segmentIndex === -1) return
    
    const segment = segments[segmentIndex]
    const minDuration = 0.5 // Minimum segment duration
    
    // For independent selections, just constrain to video bounds and minimum duration
    if (isDraggingSegment.edge === 'start') {
      const minTime = 0
      const maxTime = segment.end - minDuration
      const newStart = Math.max(minTime, Math.min(maxTime, time))
      
      setSegments(prev => prev.map(s => 
        s.id === segment.id ? { ...s, start: newStart } : s
      ))
    } else {
      const minTime = segment.start + minDuration
      const maxTime = duration
      const newEnd = Math.max(minTime, Math.min(maxTime, time))
      
      setSegments(prev => prev.map(s => 
        s.id === segment.id ? { ...s, end: newEnd } : s
      ))
    }
  }, [isDraggingSegment, duration, segments])

  const handleSegmentEdgeDragEnd = useCallback(() => {
    setIsDraggingSegment(null)
  }, [])

  useEffect(() => {
    if (isDraggingSegment) {
      window.addEventListener('mousemove', handleSegmentEdgeDrag)
      window.addEventListener('mouseup', handleSegmentEdgeDragEnd)
      return () => {
        window.removeEventListener('mousemove', handleSegmentEdgeDrag)
        window.removeEventListener('mouseup', handleSegmentEdgeDragEnd)
      }
    }
  }, [isDraggingSegment, handleSegmentEdgeDrag, handleSegmentEdgeDragEnd])

  // Preview segment on click
  const previewSegment = (segment: Segment) => {
    if (!videoRef.current) return
    videoRef.current.currentTime = segment.start
    videoRef.current.play()
  }

  // Process segment using MediaRecorder API
  const processSegmentWithMediaRecorder = async (
    videoUrl: string,
    segment: Segment
  ): Promise<Blob> => {
    console.log('[VideoEditor] Processing segment:', { start: segment.start, end: segment.end, duration: segment.end - segment.start })
    return new Promise((resolve, reject) => {
      const video = document.createElement('video')
      video.src = videoUrl
      video.crossOrigin = 'anonymous'
      video.muted = false
      video.preload = 'auto'
      
      video.onloadedmetadata = () => {
        const duration = segment.end - segment.start
        console.log('[VideoEditor] Video loaded, processing segment from', segment.start, 'to', segment.end)
        
        // Create canvas for video frames
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth || 1920
        canvas.height = video.videoHeight || 1080
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Could not get canvas context'))
          return
        }
        
        // Create media stream from canvas
        const canvasStream = canvas.captureStream(30)
        
        // Get audio from video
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
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm'
        }
        
        const mediaRecorder = new MediaRecorder(combinedStream, { mimeType })
        const chunks: Blob[] = []
        
        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            chunks.push(e.data)
          }
        }
        
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType })
          video.src = ''
          audioCtx.close()
          resolve(blob)
        }
        
        mediaRecorder.onerror = (e) => {
          reject(new Error('MediaRecorder error'))
        }
        
        // Seek to start time
        video.currentTime = segment.start
        
        let fallbackTimeout: NodeJS.Timeout | null = null
        
        // Monitor video time to stop at segment.end
        const checkTime = () => {
          if (video.currentTime >= segment.end) {
            console.log('[VideoEditor] Reached segment end at', video.currentTime, '(target:', segment.end, ')')
            video.pause()
            mediaRecorder.stop()
            canvasStream.getTracks().forEach(track => track.stop())
            combinedStream.getTracks().forEach(track => track.stop())
            video.removeEventListener('timeupdate', checkTime)
            if (fallbackTimeout) {
              clearTimeout(fallbackTimeout)
            }
          }
        }
        
        video.onseeked = () => {
          console.log('[VideoEditor] Video seeked to', video.currentTime, '(target:', segment.start, ')')
          // Verify we're at the correct start position
          if (Math.abs(video.currentTime - segment.start) > 0.1) {
            console.warn('[VideoEditor] Seek mismatch! Current:', video.currentTime, 'Expected:', segment.start)
            // Try seeking again
            video.currentTime = segment.start
            return
          }
          // Start recording
          mediaRecorder.start()
          video.addEventListener('timeupdate', checkTime)
          video.play()
          
          // Fallback timeout in case timeupdate doesn't fire reliably
          fallbackTimeout = setTimeout(() => {
            if (video.currentTime >= segment.end) {
              video.pause()
              mediaRecorder.stop()
              canvasStream.getTracks().forEach(track => track.stop())
              combinedStream.getTracks().forEach(track => track.stop())
              video.removeEventListener('timeupdate', checkTime)
            }
          }, (duration + 1) * 1000) // Add 1s buffer for safety
        }
        
        // Draw video frames to canvas
        const drawFrame = () => {
          if (video.readyState >= 2) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          }
          if (!video.paused && !video.ended) {
            requestAnimationFrame(drawFrame)
          }
        }
        video.onplay = () => drawFrame()
      }
      
      video.onerror = () => {
        reject(new Error('Failed to load video for processing'))
      }
    })
  }

  // Join multiple video segments by processing them sequentially
  const joinVideoSegments = async (
    videoUrl: string,
    segments: Segment[]
  ): Promise<Blob> => {
    if (segments.length === 0) {
      throw new Error('No segments to process')
    }
    if (segments.length === 1) {
      return await processSegmentWithMediaRecorder(videoUrl, segments[0])
    }
    
    // For multiple segments, we'll process them sequentially and combine
    // Note: This creates a continuous recording by playing segments back-to-back
    return new Promise((resolve, reject) => {
      const video = document.createElement('video')
      video.src = videoUrl
      video.crossOrigin = 'anonymous'
      video.muted = false
      video.preload = 'auto'
      
      let currentSegmentIndex = 0
      let totalDuration = 0
      segments.forEach(seg => {
        totalDuration += seg.end - seg.start
      })
      
      video.onloadedmetadata = () => {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth || 1920
        canvas.height = video.videoHeight || 1080
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Could not get canvas context'))
          return
        }
        
        const canvasStream = canvas.captureStream(30)
        const audioCtx = new AudioContext()
        const source = audioCtx.createMediaElementSource(video)
        const destination = audioCtx.createMediaStreamDestination()
        source.connect(destination)
        source.connect(audioCtx.destination)
        
        const combinedStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...destination.stream.getAudioTracks(),
        ])
        
        let mimeType = 'video/webm;codecs=vp9'
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm;codecs=vp8'
        }
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm'
        }
        
        const mediaRecorder = new MediaRecorder(combinedStream, { mimeType })
        const chunks: Blob[] = []
        
        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            chunks.push(e.data)
          }
        }
        
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType })
          video.src = ''
          audioCtx.close()
          resolve(blob)
        }
        
        mediaRecorder.onerror = () => {
          reject(new Error('MediaRecorder error'))
        }
        
        let segmentTimeout: NodeJS.Timeout | null = null
        
        const checkSegmentTime = () => {
          if (currentSegmentIndex >= segments.length) {
            return
          }
          const segment = segments[currentSegmentIndex]
          if (video.currentTime >= segment.end) {
            video.pause()
            currentSegmentIndex++
            if (currentSegmentIndex < segments.length) {
              processNextSegment()
            } else {
              mediaRecorder.stop()
              canvasStream.getTracks().forEach(track => track.stop())
              combinedStream.getTracks().forEach(track => track.stop())
            }
            video.removeEventListener('timeupdate', checkSegmentTime)
            if (segmentTimeout) {
              clearTimeout(segmentTimeout)
            }
          }
        }
        
        const processNextSegment = () => {
          if (currentSegmentIndex >= segments.length) {
            mediaRecorder.stop()
            canvasStream.getTracks().forEach(track => track.stop())
            combinedStream.getTracks().forEach(track => track.stop())
            return
          }
          
          const segment = segments[currentSegmentIndex]
          video.currentTime = segment.start
          
          video.onseeked = () => {
            if (currentSegmentIndex === 0) {
              mediaRecorder.start()
            }
            video.addEventListener('timeupdate', checkSegmentTime)
            video.play()
            
            // Fallback timeout
            const segmentDuration = segment.end - segment.start
            segmentTimeout = setTimeout(() => {
              if (video.currentTime >= segment.end) {
                video.pause()
                currentSegmentIndex++
                if (currentSegmentIndex < segments.length) {
                  processNextSegment()
                } else {
                  mediaRecorder.stop()
                  canvasStream.getTracks().forEach(track => track.stop())
                  combinedStream.getTracks().forEach(track => track.stop())
                }
                video.removeEventListener('timeupdate', checkSegmentTime)
              }
            }, (segmentDuration + 1) * 1000) // Add 1s buffer
          }
        }
        
        const drawFrame = () => {
          if (video.readyState >= 2) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          }
          if (!video.paused && !video.ended) {
            requestAnimationFrame(drawFrame)
          }
        }
        video.onplay = () => drawFrame()
        
        processNextSegment()
      }
      
      video.onerror = () => {
        reject(new Error('Failed to load video for processing'))
      }
    })
  }

  // Export
  const handleExport = async () => {
    setIsExporting(true)
    setExportProgress(0)
    setError('')

    try {
      // Fetch original video blob
      setExportProgress(5)
      const response = await fetch(videoUrl)
      if (!response.ok) {
        throw new Error('Failed to fetch video')
      }
      const originalBlob = await response.blob()
      setExportProgress(10)
      
      // Check if using simple trim or advanced multiple cuts
      const keptSegments = editMode === 'advanced' && segments.length > 0
        ? segments.filter(seg => seg.keep).sort((a, b) => a.start - b.start)
        : [{ id: 'simple', start: trimStart, end: trimEnd, keep: true }]
      
      const useAdvanced = editMode === 'advanced' && segments.length > 0
      
      // Validate we have segments to keep
      if (keptSegments.length === 0) {
        throw new Error('No segments marked as KEEP. Please mark at least one segment to keep.')
      }
      
      // If no changes in simple mode, use original
      if (!useAdvanced) {
        const noChanges = Math.abs(trimStart) < 0.1 && Math.abs(trimEnd - duration) < 0.1
        if (noChanges) {
          if (saveMode === 'new') {
            await saveAsNew(originalBlob)
          } else {
            setExportProgress(100)
            setTimeout(onSaved, 300)
          }
          return
        }
      } else {
        // Check if kept segments cover entire video (no actual edits)
        const totalKept = getTotalKeptDuration()
        if (Math.abs(totalKept - duration) < 0.1 && keptSegments.length === 1 && 
            Math.abs(keptSegments[0].start) < 0.1 && Math.abs(keptSegments[0].end - duration) < 0.1) {
          if (saveMode === 'new') {
            await saveAsNew(originalBlob)
          } else {
            setExportProgress(100)
            setTimeout(onSaved, 300)
          }
          return
        }
      }

      setExportProgress(15)
      let exportedBlob: Blob
      
      // Process using MediaRecorder API
      if (keptSegments.length > 1) {
        // Multiple segments: process and join sequentially
        setExportProgress(20)
        exportedBlob = await joinVideoSegments(videoUrl, keptSegments)
        setExportProgress(90)
      } else {
        // Single segment: process directly
        setExportProgress(20)
        const segment = keptSegments[0]
        exportedBlob = await processSegmentWithMediaRecorder(videoUrl, segment)
        setExportProgress(85)
      }
      
      console.log('[VideoEditor] Processed video size:', exportedBlob.size)

      if (saveMode === 'replace') {
        await saveReplace(exportedBlob)
      } else {
        await saveAsNew(exportedBlob)
      }
      
    } catch (err: any) {
      console.error('Export error:', err)
      setError(err.response?.data?.error || err.message || 'Failed to export video')
    } finally {
      setIsExporting(false)
    }
  }

  const saveReplace = async (blob: Blob) => {
    try {
      setExportProgress(90)
      console.log('[VideoEditor] Uploading edited video, size:', blob.size)
      
      const fileName = `${contentTitle.replace(/[^a-zA-Z0-9]/g, '_')}_edited_${Date.now()}.webm`
      const storagePath = await uploadVideo(blob, fileName, (progress) => {
        setExportProgress(90 + Math.floor(progress * 0.07))
      })
      
      console.log('[VideoEditor] Upload complete, storage path:', storagePath)
      setExportProgress(98)
      
      await api.patch(`/content/${contentId}`, {
        storage_path: storagePath,
        size: blob.size,
      })
      
      console.log('[VideoEditor] Content updated successfully')
      setExportProgress(100)
      setTimeout(onSaved, 500)
    } catch (err: any) {
      console.error('[VideoEditor] Save replace error:', err)
      throw new Error(err.response?.data?.error || err.message || 'Failed to save video')
    }
  }

  const saveAsNew = async (blob: Blob) => {
    try {
      setExportProgress(90)
      console.log('[VideoEditor] Uploading as new video, size:', blob.size)
      
      const fileName = `${newTitle.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.webm`
      const storagePath = await uploadVideo(blob, fileName, (progress) => {
        setExportProgress(90 + Math.floor(progress * 0.07))
      })
      
      console.log('[VideoEditor] Upload complete, storage path:', storagePath)
      setExportProgress(98)
      
      const finalDuration = editMode === 'advanced' 
        ? Math.round(getTotalKeptDuration())
        : Math.round(trimmedDuration)
      
      await api.post('/content', {
        type: 'video',
        title: newTitle.trim(),
        privacy_mode: 'public',
        storage_path: storagePath,
        size: blob.size,
        mime_type: 'video/webm',
        duration: finalDuration,
      })
      
      console.log('[VideoEditor] New content created successfully')
      setExportProgress(100)
      setTimeout(onSaved, 500)
    } catch (err: any) {
      console.error('[VideoEditor] Save as new error:', err)
      throw new Error(err.response?.data?.error || err.message || 'Failed to save video')
    }
  }

  const trimmedDuration = trimEnd - trimStart
  const hasChanges = trimStart > 0 || trimEnd < duration

  return (
    <div className="editor-overlay" onClick={onClose}>
      <div className="editor-modal" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="editor-header">
          <div className="editor-title">
            <span className="editor-icon">✂️</span>
            <div>
              <h2>Trim Video</h2>
              <p className="editor-subtitle">{contentTitle}</p>
            </div>
          </div>
          <button className="editor-close" onClick={onClose}>✕</button>
        </div>

        {/* Scrollable Content */}
        <div className="editor-content">
          {/* Video Preview */}
          <div className="editor-video-section">
          <div className="video-container">
          <video
            key={videoUrl}
            ref={(el) => {
              videoRef.current = el
            }}
            src={videoUrl}
            onLoadedMetadata={handleLoadedMetadata}
            onCanPlay={handleCanPlay}
            onDurationChange={handleDurationChange}
            onTimeUpdate={handleTimeUpdate}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onError={handleVideoError}
            onLoadStart={() => {
              console.log('[VideoEditor] Video load started, URL:', videoUrl)
            }}
            onLoadedData={() => {
              console.log('[VideoEditor] Video data loaded')
              tryGetDuration()
            }}
            preload="auto"
            playsInline
            crossOrigin="anonymous"
          />
            
            {!videoCanPlay && !videoError && (
              <div 
                className="video-loading" 
                key="main-loader"
                style={{ display: videoCanPlay ? 'none' : 'flex' }}
              >
                <div className="loader"></div>
                <span>Loading video...</span>
                <span className="loading-hint">This may take a moment for longer videos</span>
              </div>
            )}
            
            {/* Force hide all loaders when video can play - CSS safety net */}
            {videoCanPlay && (
              <style>{`
                .video-container .video-loading {
                  display: none !important;
                  visibility: hidden !important;
                  opacity: 0 !important;
                  pointer-events: none !important;
                }
              `}</style>
            )}
            
            {videoError && (
              <div className="video-error">
                <span>⚠️</span>
                <p>Failed to load video</p>
              </div>
            )}
            
            
            {videoCanPlay && !isPlaying && (
              <button className="play-btn-overlay" onClick={togglePlay}>
                ▶
              </button>
            )}
          </div>

          {/* Video Controls */}
          <div className="video-controls">
            <button className="ctrl-btn" onClick={togglePlay} disabled={!videoCanPlay}>
              {isPlaying ? '⏸' : '▶'}
            </button>
            <span className="time-display">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Mode Toggle */}
        {videoLoaded && (
          <div className="mode-toggle-section">
            <label className="mode-toggle">
              <input
                type="radio"
                checked={editMode === 'simple'}
                onChange={() => setEditMode('simple')}
              />
              <span>Simple Trim</span>
            </label>
            <label className="mode-toggle">
              <input
                type="radio"
                checked={editMode === 'advanced'}
                onChange={() => {
                  setEditMode('advanced')
                  // Initialize segments when switching to advanced mode
                  if (videoLoaded && duration > 0) {
                    if (segments.length === 0) {
                      const newSegment = { id: '1', start: 0, end: duration, keep: true }
                      setSegments([newSegment])
                      setSelectedSegmentId('1')
                    } else if (!selectedSegmentId) {
                      // Auto-select first segment if none selected
                      const sorted = [...segments].sort((a, b) => a.start - b.start)
                      setSelectedSegmentId(sorted[0].id)
                    }
                  }
                }}
              />
              <span>Multiple Cuts & Join</span>
            </label>
          </div>
        )}

        {/* Trim Section */}
        {videoLoaded && editMode === 'simple' && (
          <div className="trim-section">
            <div className="trim-header">
              <h3>✂️ Trim Selection</h3>
              <div className="trim-stats">
                <span className="stat selected">
                  {formatTime(trimmedDuration)} selected
                </span>
                {hasChanges && (
                  <span className="stat removed">
                    {formatTime(duration - trimmedDuration)} will be removed
                  </span>
                )}
              </div>
            </div>

            {/* Progress/Trim Bar with Thumbnails */}
            <div className="trim-bar-container">
              <div 
                className="trim-bar has-thumbnails" 
                ref={progressRef}
                onClick={handleProgressClick}
              >
                {/* Thumbnail Strip Background */}
                <div className="thumbnail-strip">
                  {thumbnailsLoading ? (
                    <div className="thumbnail-loading">
                      <span>Loading preview...</span>
                    </div>
                  ) : thumbnails.length > 0 ? (
                    thumbnails.map((thumb, index) => (
                      <div 
                        key={index} 
                        className="thumbnail-frame"
                        style={{ backgroundImage: `url(${thumb})` }}
                      />
                    ))
                  ) : (
                    <div className="thumbnail-placeholder">
                      <span>Video Preview</span>
                    </div>
                  )}
                </div>
                
                {/* Inactive regions (darkened) */}
                <div 
                  className="inactive-region left"
                  style={{ width: `${(trimStart / duration) * 100}%` }}
                />
                <div 
                  className="inactive-region right"
                  style={{ width: `${((duration - trimEnd) / duration) * 100}%` }}
                />

                {/* Active region highlight */}
                <div 
                  className="active-region"
                  style={{ 
                    left: `${(trimStart / duration) * 100}%`,
                    width: `${((trimEnd - trimStart) / duration) * 100}%`
                  }}
                />

                {/* Trim handles */}
                <div 
                  className="trim-handle left"
                  style={{ left: `${(trimStart / duration) * 100}%` }}
                  onMouseDown={() => setIsDragging('start')}
                >
                  <div className="handle-grip">|||</div>
                </div>
                <div 
                  className="trim-handle right"
                  style={{ left: `${(trimEnd / duration) * 100}%` }}
                  onMouseDown={() => setIsDragging('end')}
                >
                  <div className="handle-grip">|||</div>
                </div>

                {/* Playhead */}
                <div 
                  className="playhead"
                  style={{ left: `${(currentTime / duration) * 100}%` }}
                />
              </div>

              {/* Time labels */}
              <div className="trim-labels">
                <span>{formatTime(trimStart)}</span>
                <span>{formatTime(trimEnd)}</span>
              </div>
            </div>

            {/* Quick Trim Buttons */}
            <div className="quick-trim-row">
              <div className="trim-group">
                <label>Start:</label>
                <button onClick={() => adjustTrimStart(-5)}>-5s</button>
                <button onClick={() => adjustTrimStart(-1)}>-1s</button>
                <button onClick={() => adjustTrimStart(1)}>+1s</button>
                <button onClick={() => adjustTrimStart(5)}>+5s</button>
              </div>
              <div className="trim-group">
                <label>End:</label>
                <button onClick={() => adjustTrimEnd(-5)}>-5s</button>
                <button onClick={() => adjustTrimEnd(-1)}>-1s</button>
                <button onClick={() => adjustTrimEnd(1)}>+1s</button>
                <button onClick={() => adjustTrimEnd(5)}>+5s</button>
              </div>
              <button className="reset-btn" onClick={resetTrim}>
                ↺ Reset
              </button>
            </div>
          </div>
        )}

        {/* Multiple Cuts Section */}
        {videoLoaded && editMode === 'advanced' && (
          <div className="trim-section advanced-mode">
            {/* Interactive Timeline */}
            <div className="advanced-timeline-section">
              <div className="timeline-header">
                <h3>🎬 Multi-Selection Editor</h3>
                <div className="timeline-actions">
                  <button 
                    className="add-selection-btn"
                    onClick={() => {
                      // Add a new selection at current time
                      const selectionDuration = Math.min(5, duration * 0.1) // 5 seconds or 10% of video
                      const start = Math.max(0, currentTime - selectionDuration / 2)
                      const end = Math.min(duration, start + selectionDuration)
                      
                      // Check for overlaps and adjust
                      const newSegment: Segment = {
                        id: `seg-${Date.now()}`,
                        start,
                        end,
                        keep: true
                      }
                      setSegments(prev => [...prev, newSegment])
                      setSelectedSegmentId(newSegment.id)
                    }}
                    title="Add new selection range"
                  >
                    ➕ Add Selection
                  </button>
                  <button className="reset-btn-small" onClick={() => {
                    setSegments([])
                    setSelectedSegmentId(null)
                  }}>
                    ↺ Clear All
                  </button>
                </div>
              </div>
              
              {/* Visual Timeline with Thumbnails */}
              <div className="advanced-timeline-container">
                <div 
                  className="advanced-timeline multi-select" 
                  ref={progressRef}
                  onClick={handleProgressClick}
                >
                  {/* Thumbnail Strip Background */}
                  <div className="thumbnail-strip">
                    {thumbnailsLoading ? (
                      <div className="thumbnail-loading">
                        <span>Loading preview...</span>
                      </div>
                    ) : thumbnails.length > 0 ? (
                      thumbnails.map((thumb, index) => (
                        <div 
                          key={index} 
                          className="thumbnail-frame"
                          style={{ backgroundImage: `url(${thumb})` }}
                        />
                      ))
                    ) : (
                      <div className="thumbnail-placeholder">
                        <span>Video Preview</span>
                      </div>
                    )}
                  </div>
                  
                  {/* Selection Ranges with Handles */}
                  {segments.map((segment, index) => (
                    <div
                      key={segment.id}
                      className={`selection-range ${segment.keep ? 'keep' : 'cut'} ${selectedSegmentId === segment.id ? 'selected' : ''}`}
                      style={{
                        left: `${(segment.start / duration) * 100}%`,
                        width: `${((segment.end - segment.start) / duration) * 100}%`
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedSegmentId(segment.id)
                      }}
                    >
                      {/* Left Handle */}
                      <div 
                        className="range-handle left"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          setIsDraggingSegment({ segmentId: segment.id, edge: 'start' })
                        }}
                      >
                        <span className="handle-bar">|||</span>
                      </div>
                      
                      {/* Range Content */}
                      <div className="range-content">
                        <span className="range-label">
                          {segment.keep ? '✓ KEEP' : '✗ CUT'}
                        </span>
                        <span className="range-duration">
                          {formatTime(segment.end - segment.start)}
                        </span>
                      </div>
                      
                      {/* Right Handle */}
                      <div 
                        className="range-handle right"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          setIsDraggingSegment({ segmentId: segment.id, edge: 'end' })
                        }}
                      >
                        <span className="handle-bar">|||</span>
                      </div>
                      
                      {/* Quick Toggle Button */}
                      <button
                        className={`range-toggle ${segment.keep ? 'keep' : 'cut'}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleSegmentKeep(segment.id)
                        }}
                        title={segment.keep ? 'Click to mark as CUT' : 'Click to mark as KEEP'}
                      >
                        {segment.keep ? '✓' : '✗'}
                      </button>
                      
                      {/* Delete Button */}
                      <button
                        className="range-delete"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSegments(prev => prev.filter(s => s.id !== segment.id))
                          if (selectedSegmentId === segment.id) {
                            setSelectedSegmentId(null)
                          }
                        }}
                        title="Remove this selection"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  
                  {/* Playhead */}
                  <div 
                    className="playhead"
                    style={{ left: `${(currentTime / duration) * 100}%` }}
                  />
                </div>
                
                {/* Time markers */}
                <div className="time-markers">
                  <span>0:00</span>
                  <span>{formatTime(duration / 4)}</span>
                  <span>{formatTime(duration / 2)}</span>
                  <span>{formatTime(duration * 3 / 4)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>
              
              <p className="timeline-hint">
                Click "Add Selection" to create ranges • Drag handles to adjust • Toggle ✓/✗ to Keep or Cut
              </p>
            </div>

            {/* Selections List */}
            <div className="selections-list-section">
              <div className="selections-header">
                <h4>📋 Your Selections ({segments.length})</h4>
                {segments.length === 0 && (
                  <span className="no-selections-hint">Click "Add Selection" to start</span>
                )}
              </div>
              
              {segments.length > 0 && (
                <div className="selections-list">
                  {segments.sort((a, b) => a.start - b.start).map((segment, index) => (
                    <div 
                      key={segment.id}
                      className={`selection-item ${segment.keep ? 'keep' : 'cut'} ${selectedSegmentId === segment.id ? 'selected' : ''}`}
                      onClick={() => setSelectedSegmentId(segment.id)}
                    >
                      <div className="selection-item-header">
                        <span className="selection-number">#{index + 1}</span>
                        <span className={`selection-status ${segment.keep ? 'keep' : 'cut'}`}>
                          {segment.keep ? '✓ KEEP' : '✗ CUT'}
                        </span>
                      </div>
                      
                      <div className="selection-item-time">
                        <span className="time-range">{formatTime(segment.start)} → {formatTime(segment.end)}</span>
                        <span className="time-duration">{formatTime(segment.end - segment.start)}</span>
                      </div>
                      
                      <div className="selection-item-actions">
                        <button
                          className={`toggle-status-btn ${segment.keep ? 'keep' : 'cut'}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleSegmentKeep(segment.id)
                          }}
                        >
                          {segment.keep ? 'Mark as CUT' : 'Mark as KEEP'}
                        </button>
                        <button
                          className="preview-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            previewSegment(segment)
                          }}
                        >
                          ▶
                        </button>
                        <button
                          className="delete-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSegments(prev => prev.filter(s => s.id !== segment.id))
                            if (selectedSegmentId === segment.id) setSelectedSegmentId(null)
                          }}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Summary */}
            <div className="multi-select-summary">
              <div className="summary-row">
                <div className="summary-item keep">
                  <span className="summary-icon">✓</span>
                  <span className="summary-label">Keep</span>
                  <span className="summary-count">{segments.filter(s => s.keep).length}</span>
                  <span className="summary-duration">{formatTime(getTotalKeptDuration())}</span>
                </div>
                <div className="summary-item cut">
                  <span className="summary-icon">✗</span>
                  <span className="summary-label">Cut</span>
                  <span className="summary-count">{segments.filter(s => !s.keep).length}</span>
                  <span className="summary-duration">{formatTime(segments.filter(s => !s.keep).reduce((sum, s) => sum + (s.end - s.start), 0))}</span>
                </div>
                <div className="summary-item total">
                  <span className="summary-icon">📹</span>
                  <span className="summary-label">Final</span>
                  <span className="summary-duration final">{formatTime(getTotalKeptDuration())}</span>
                </div>
              </div>
              
              {segments.filter(s => s.keep).length === 0 && segments.length > 0 && (
                <p className="summary-warning">⚠️ No segments marked as KEEP. Mark at least one to save.</p>
              )}
            </div>
          </div>
        )}

        {/* Save Options */}
        <div className="save-section">
          <div className="save-options">
            <label className={`save-option ${saveMode === 'replace' ? 'active' : ''}`}>
              <input 
                type="radio" 
                checked={saveMode === 'replace'} 
                onChange={() => setSaveMode('replace')}
              />
              <span className="option-content">
                <span className="option-icon">🔄</span>
                <span className="option-label">Replace original</span>
              </span>
            </label>
            <label className={`save-option ${saveMode === 'new' ? 'active' : ''}`}>
              <input 
                type="radio" 
                checked={saveMode === 'new'} 
                onChange={() => setSaveMode('new')}
              />
              <span className="option-content">
                <span className="option-icon">📋</span>
                <span className="option-label">Save as copy</span>
              </span>
            </label>
          </div>

          {saveMode === 'new' && (
            <input
              type="text"
              className="title-input"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="Enter new title..."
            />
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="editor-error">
            <span>⚠️</span> {error}
          </div>
        )}

        {/* Export Progress */}
        {isExporting && (
          <div className="export-bar">
            <div className="export-fill" style={{ width: `${exportProgress}%` }} />
            <span className="export-text">
              {exportProgress < 30 ? 'Preparing...' : 
               exportProgress < 80 ? 'Processing...' : 
               exportProgress < 100 ? 'Uploading...' : 'Done!'}
              {' '}{exportProgress}%
            </span>
          </div>
        )}
        </div>

        {/* Actions */}
        <div className="editor-actions">
          <button className="btn-cancel" onClick={onClose} disabled={isExporting}>
            Cancel
          </button>
          <button 
            className="btn-save"
            onClick={handleExport}
            disabled={
              isExporting || 
              !videoLoaded || 
              (saveMode === 'new' && !newTitle.trim()) ||
              (editMode === 'advanced' && segments.length > 0 && segments.filter(s => s.keep).length === 0)
            }
            title={
              !videoLoaded ? 'Loading video...' :
              (editMode === 'advanced' && segments.length > 0 && segments.filter(s => s.keep).length === 0) ? 'Mark at least one segment as KEEP' :
              ''
            }
          >
            {isExporting 
              ? 'Processing...' 
              : editMode === 'advanced' && segments.length > 0
                ? `✂️ Join & Save (${formatTime(getTotalKeptDuration())})`
                : hasChanges 
                  ? '✂️ Save Trimmed' 
                  : '✓ Save'}
          </button>
        </div>
      </div>
    </div>
  )
})

export default VideoEditorModal
