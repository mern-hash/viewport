import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useScreenRecorder } from '../hooks/useScreenRecorder'
import { uploadVideo } from '../services/uploadService'
import { api } from '../services/api'
import VideoEditor from './VideoEditor'
import './RecordingWidget.css'

interface RecordingWidgetProps {
  onClose: () => void
  onComplete: () => void
}

type Step = 'setup' | 'permissions' | 'countdown' | 'recording' | 'preview' | 'editing' | 'saving'
type RecordingMode = 'screen-camera' | 'screen-only' | 'camera-only'

export default function RecordingWidget({ onClose, onComplete }: RecordingWidgetProps) {
  const [step, setStep] = useState<Step>('setup')
  const [title, setTitle] = useState('')
  const [privacyMode, setPrivacyMode] = useState<'public' | 'private' | 'comment_access' | 'password'>('public')
  const [password, setPassword] = useState('')
  const [audioEnabled, setAudioEnabled] = useState(true)
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [screenEnabled, setScreenEnabled] = useState(true)
  const [recordingMode, setRecordingMode] = useState<RecordingMode>('screen-camera')
  const [countdown, setCountdown] = useState(3)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const [cameraPosition, setCameraPosition] = useState({ x: window.innerWidth - 220, y: window.innerHeight - 240 })
  const [controlPosition, setControlPosition] = useState({ x: (window.innerWidth - 400) / 2, y: window.innerHeight - 100 })
  const [isDraggingCamera, setIsDraggingCamera] = useState(false)
  const [isDraggingControl, setIsDraggingControl] = useState(false)
  const [showCameraMenu, setShowCameraMenu] = useState(false)
  const [cameraSize, setCameraSize] = useState<'small' | 'medium' | 'large'>('medium')
  const [frameSize, setFrameSize] = useState<{
    name: string
    width: number
    height: number
  }>({
    name: 'Facebook Landscape',
    width: 1280,
    height: 720
  })
  const [isPipActive, setIsPipActive] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [permissionStatus, setPermissionStatus] = useState('')
  const [editedBlob, setEditedBlob] = useState<Blob | null>(null)
  const [editedDuration, setEditedDuration] = useState<number>(0)
  
  const cameraVideoRef = useRef<HTMLVideoElement>(null)
  const pipVideoRef = useRef<HTMLVideoElement>(null)
  const previewVideoRef = useRef<HTMLVideoElement>(null)
  const dragStartRef = useRef({ x: 0, y: 0 })

  const {
    isRecording,
    isPaused,
    recordingTime,
    cameraStream,
    streamsReady,
    blob,
    requestPermissions,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelRecording,
    resetRecording,
    formatTime,
  } = useScreenRecorder()

  // Update recording mode when toggles change
  useEffect(() => {
    if (screenEnabled && cameraEnabled) {
      setRecordingMode('screen-camera')
    } else if (screenEnabled && !cameraEnabled) {
      setRecordingMode('screen-only')
    } else {
      setRecordingMode('camera-only')
    }
  }, [screenEnabled, cameraEnabled])

  // Connect camera stream to video elements using callback refs
  const setCameraVideoRef = useCallback((node: HTMLVideoElement | null) => {
    if (node) {
      cameraVideoRef.current = node
      if (cameraStream) {
        // Only connect if not already connected
        if (node.srcObject !== cameraStream) {
          node.srcObject = cameraStream
          node.play().catch(e => console.log('Camera play error:', e))
        }
        setCameraReady(true)
      }
    } else {
      cameraVideoRef.current = null
    }
  }, [cameraStream])

  const setPipVideoRef = useCallback((node: HTMLVideoElement | null) => {
    if (node) {
      pipVideoRef.current = node
      if (cameraStream) {
        // Only connect if not already connected
        if (node.srcObject !== cameraStream) {
          node.srcObject = cameraStream
          node.play().catch(e => console.log('PiP play error:', e))
        }
      }
    } else {
      pipVideoRef.current = null
    }
  }, [cameraStream])

  // Memoize aspect ratio to prevent recalculation on every render
  const aspectRatio = useMemo(() => {
    return `${frameSize.width} / ${frameSize.height}`
  }, [frameSize.width, frameSize.height])

  // Connect stream when it becomes available (only once, prevent duplicate connections)
  useEffect(() => {
    if (!cameraStream) return

    // Only connect to camera video if it exists and doesn't already have the stream
    if (cameraVideoRef.current && cameraVideoRef.current.srcObject !== cameraStream) {
      const video = cameraVideoRef.current
      video.srcObject = cameraStream
      video.play().catch(e => console.log('Camera play error:', e))
      setCameraReady(true)
    }

    // Only connect to PiP video if it exists and doesn't already have the stream
    if (pipVideoRef.current && pipVideoRef.current.srcObject !== cameraStream) {
      const video = pipVideoRef.current
      video.srcObject = cameraStream
      video.play().catch(e => console.log('PiP play error:', e))
    }
  }, [cameraStream])

  // Handle recording complete - create preview URL
  useEffect(() => {
    if (blob && step === 'recording') {
      const url = URL.createObjectURL(blob)
      setPreviewUrl(url)
      setStep('preview')
      exitPip()
    }
  }, [blob, step])

  // Cleanup preview URL
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  // Setup MediaSession API for system-level controls (media keys)
  useEffect(() => {
    if ('mediaSession' in navigator && isRecording) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title || 'Recording in progress',
        artist: 'ViewPulse',
        album: 'Screen Recording',
      })

      navigator.mediaSession.setActionHandler('pause', () => {
        if (!isPaused) pauseRecording()
      })

      navigator.mediaSession.setActionHandler('play', () => {
        if (isPaused) resumeRecording()
      })

      navigator.mediaSession.setActionHandler('stop', () => {
        handleStopRecording()
      })

      navigator.mediaSession.playbackState = isPaused ? 'paused' : 'playing'
    }

    return () => {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.setActionHandler('pause', null)
        navigator.mediaSession.setActionHandler('play', null)
        navigator.mediaSession.setActionHandler('stop', null)
      }
    }
  }, [isRecording, isPaused, title])

  // Enter Picture-in-Picture mode for camera
  const enterPip = useCallback(async () => {
    if (pipVideoRef.current && document.pictureInPictureEnabled) {
      try {
        await pipVideoRef.current.requestPictureInPicture()
        setIsPipActive(true)
      } catch (err) {
        console.log('PiP not available:', err)
      }
    }
  }, [])

  // Exit Picture-in-Picture mode
  const exitPip = useCallback(async () => {
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture()
        setIsPipActive(false)
      } catch (err) {
        console.log('Error exiting PiP:', err)
      }
    }
  }, [])

  // Listen for PiP events
  useEffect(() => {
    const video = pipVideoRef.current
    if (!video) return

    const handlePipEnter = () => setIsPipActive(true)
    const handlePipLeave = () => setIsPipActive(false)

    video.addEventListener('enterpictureinpicture', handlePipEnter)
    video.addEventListener('leavepictureinpicture', handlePipLeave)

    return () => {
      video.removeEventListener('enterpictureinpicture', handlePipEnter)
      video.removeEventListener('leavepictureinpicture', handlePipLeave)
    }
  }, [cameraStream])

  // Step 1: Request permissions (get streams but don't record yet)
  const handleStartRecording = async () => {
    if (!title.trim()) {
      setError('Please enter a title')
      return
    }

    if (!screenEnabled && !cameraEnabled) {
      setError('Please enable at least screen or camera')
      return
    }
    
    setError('')
    setStep('permissions')
    setPermissionStatus('Requesting permissions...')

    try {
      // Request permissions and get streams (but DON'T start recording yet)
      await requestPermissions({
        audio: audioEnabled,
        video: cameraEnabled,
        screen: screenEnabled,
        screenSource: 'screen',
        frameSize: recordingMode === 'camera-only' ? { width: frameSize.width, height: frameSize.height } : undefined,
      })

      setPermissionStatus('Permissions granted! Starting countdown...')
      
      // Small delay to show success message
      await new Promise(resolve => setTimeout(resolve, 500))
      
      // Now start the countdown (recording will start AFTER countdown)
      startCountdown()
    } catch (err: any) {
      setError(err.message || 'Failed to get permissions')
      setStep('setup')
    }
  }

  // Step 2: Countdown, then actually start recording
  const startCountdown = () => {
    setStep('countdown')
    let count = 3
    setCountdown(count)
    
    const countdownInterval = setInterval(() => {
      count--
      setCountdown(count)
      if (count === 0) {
        clearInterval(countdownInterval)
        // NOW actually start recording (streams are already ready)
        actuallyStartRecording()
      }
    }, 1000)
  }

  // Step 3: Start the actual MediaRecorder
  const actuallyStartRecording = async () => {
    try {
      await startRecording() // Streams already acquired, just start recording
      setStep('recording')
    } catch (err: any) {
      setError(err.message || 'Failed to start recording')
      cancelRecording()
      setStep('setup')
    }
  }

  const handleStopRecording = () => {
    stopRecording()
    exitPip()
  }

  const handleSave = async () => {
    const blobToSave = editedBlob || blob
    if (!blobToSave) return

    setStep('saving')
    setUploading(true)
    setError('')

    try {
      const fileName = `${title.replace(/\s+/g, '_')}.webm`
      const storagePath = await uploadVideo(blobToSave, fileName, (progress) => {
        setUploadProgress(progress)
      })

      await api.post('/content', {
        type: 'video',
        title: title.trim(),
        privacy_mode: privacyMode,
        password: privacyMode === 'password' ? password : undefined,
        storage_path: storagePath,
        size: blobToSave.size,
        mime_type: 'video/webm',
      })

      onComplete()
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to save')
      setStep('preview')
    } finally {
      setUploading(false)
    }
  }

  const handleDiscard = () => {
    exitPip()
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    cancelRecording()
    onClose()
  }

  const handleRecordAgain = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    setEditedBlob(null)
    setEditedDuration(0)
    resetRecording()
    setCameraReady(false)
    setStep('setup')
  }

  const handleOpenEditor = () => {
    setStep('editing')
  }

  const handleEditorSave = (newBlob: Blob, newDuration: number) => {
    setEditedBlob(newBlob)
    setEditedDuration(newDuration)
    // Update preview URL
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    const newUrl = URL.createObjectURL(newBlob)
    setPreviewUrl(newUrl)
    setStep('preview')
  }

  const handleEditorCancel = () => {
    setStep('preview')
  }

  // Drag handlers
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingCamera) {
        setCameraPosition({
          x: Math.max(0, Math.min(window.innerWidth - 200, e.clientX - dragStartRef.current.x)),
          y: Math.max(0, Math.min(window.innerHeight - 200, e.clientY - dragStartRef.current.y)),
        })
      }
      if (isDraggingControl) {
        setControlPosition({
          x: Math.max(0, Math.min(window.innerWidth - 400, e.clientX - dragStartRef.current.x)),
          y: Math.max(0, Math.min(window.innerHeight - 70, e.clientY - dragStartRef.current.y)),
        })
      }
    }

    const handleMouseUp = () => {
      setIsDraggingCamera(false)
      setIsDraggingControl(false)
    }

    if (isDraggingCamera || isDraggingControl) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDraggingCamera, isDraggingControl])

  const handleCameraDragStart = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingCamera(true)
    dragStartRef.current = {
      x: e.clientX - cameraPosition.x,
      y: e.clientY - cameraPosition.y,
    }
  }

  const handleControlDragStart = (e: React.MouseEvent) => {
    e.preventDefault()
    setIsDraggingControl(true)
    dragStartRef.current = {
      x: e.clientX - controlPosition.x,
      y: e.clientY - controlPosition.y,
    }
  }

  const cameraSizes = {
    small: { width: 120, height: 90 },
    medium: { width: 180, height: 135 },
    large: { width: 280, height: 210 },
  }

  // Format file size
  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // Floating elements that should always be on top
  const floatingElements = (
    <>
      {/* Hidden PiP video - always rendered when we have camera stream */}
      {/* Hidden PiP video element - Only render when not in camera-only mode */}
      {cameraStream && recordingMode !== 'camera-only' && (
        <video
          ref={setPipVideoRef}
          autoPlay
          muted
          playsInline
          className="hidden-pip-video"
        />
      )}

      {/* Camera-Only Large Preview - Shows during recording for camera-only mode */}
      {step === 'recording' && recordingMode === 'camera-only' && cameraStream && (
        <div className="camera-only-preview-container">
          <div 
            className="camera-only-preview"
            style={{
              aspectRatio: aspectRatio,
              maxWidth: '90vw',
              maxHeight: '80vh',
            }}
          >
            <video 
              ref={setCameraVideoRef}
              autoPlay 
              muted 
              playsInline
              className="camera-preview-video"
            />
            {!cameraReady && (
              <div className="camera-loading">
                <span>📹</span>
                <span>Loading...</span>
              </div>
            )}
            <div className="camera-preview-info">
              <span className="preview-size-label">
                {frameSize.name} ({frameSize.width}×{frameSize.height})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Camera Bubble - Shows during recording for screen modes (when not in PiP mode) */}
      {step === 'recording' && recordingMode !== 'camera-only' && cameraEnabled && cameraStream && !isPipActive && (
        <div 
          className={`camera-bubble camera-${cameraSize}`}
          style={{ 
            left: cameraPosition.x, 
            top: cameraPosition.y,
            width: cameraSizes[cameraSize].width,
            height: cameraSizes[cameraSize].height,
          }}
          onMouseDown={handleCameraDragStart}
        >
          <video 
            ref={setCameraVideoRef}
            autoPlay 
            muted 
            playsInline
          />
          {!cameraReady && (
            <div className="camera-loading">
              <span>📹</span>
              <span>Loading...</span>
            </div>
          )}
          <div className="camera-controls">
            <button 
              className="camera-menu-btn"
              onClick={(e) => {
                e.stopPropagation()
                setShowCameraMenu(!showCameraMenu)
              }}
            >
              ⚙️
            </button>
            {showCameraMenu && (
              <div className="camera-menu" onClick={(e) => e.stopPropagation()}>
                <button onClick={() => { setCameraSize('small'); setShowCameraMenu(false) }}>
                  📐 Small
                </button>
                <button onClick={() => { setCameraSize('medium'); setShowCameraMenu(false) }}>
                  📐 Medium
                </button>
                <button onClick={() => { setCameraSize('large'); setShowCameraMenu(false) }}>
                  📐 Large
                </button>
                <hr />
                <button onClick={() => { enterPip(); setShowCameraMenu(false) }}>
                  🖼️ Pop out (PiP)
                </button>
                <button onClick={() => { setCameraEnabled(false); setShowCameraMenu(false) }}>
                  🚫 Hide Camera
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PiP Active Indicator */}
      {step === 'recording' && isPipActive && (
        <div className="pip-indicator-inline">
          <span>🖼️ Camera in Picture-in-Picture</span>
          <button onClick={exitPip}>Exit PiP</button>
        </div>
      )}

      {/* Recording Control Bar - Draggable */}
      {step === 'recording' && (
        <div 
          className="recording-control-inline"
          style={{ 
            left: controlPosition.x, 
            top: controlPosition.y,
            transform: 'none',
          }}
        >
          <div 
            className="control-drag-handle"
            onMouseDown={handleControlDragStart}
            title="Drag to move"
          >
            ⋮⋮
          </div>

          <div className={`rec-indicator ${isPaused ? 'paused' : ''}`}>
            <span className="rec-dot"></span>
            <span className="rec-time">{formatTime(recordingTime)}</span>
          </div>

          <div className="control-buttons">
            <button 
              className={`ctrl-btn ${!audioEnabled ? 'off' : ''}`}
              onClick={() => setAudioEnabled(!audioEnabled)}
              title={audioEnabled ? 'Mute' : 'Unmute'}
            >
              {audioEnabled ? '🎤' : '🔇'}
            </button>

            {recordingMode !== 'screen-only' && (
              <button 
                className={`ctrl-btn ${!cameraEnabled ? 'off' : ''}`}
                onClick={() => {
                  if (cameraEnabled) exitPip()
                  setCameraEnabled(!cameraEnabled)
                }}
                title={cameraEnabled ? 'Hide Camera' : 'Show Camera'}
              >
                {cameraEnabled ? '📹' : '📷'}
              </button>
            )}

            {cameraEnabled && cameraStream && !isPipActive && (
              <button 
                className="ctrl-btn pip-btn"
                onClick={enterPip}
                title="Camera PiP (stays visible across tabs)"
              >
                🖼️
              </button>
            )}

            <div className="control-divider"></div>

            {isPaused ? (
              <button className="ctrl-btn resume" onClick={resumeRecording} title="Resume">
                ▶️
              </button>
            ) : (
              <button className="ctrl-btn pause" onClick={pauseRecording} title="Pause">
                ⏸️
              </button>
            )}

            <button className="ctrl-btn stop" onClick={handleStopRecording} title="Stop Recording">
              ⏹️
            </button>
          </div>
        </div>
      )}
    </>
  )

  // Prevent body scroll when popup is open
  useEffect(() => {
    if (step === 'setup') {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [step])

  return (
    <>
      {/* Setup Panel */}
      {step === 'setup' && (
        <>
          <div className="recording-setup-overlay" onClick={onClose}></div>
          <div 
            className={`recording-setup-panel ${recordingMode === 'camera-only' ? 'camera-mode' : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
          <div className="setup-panel-header">
            <span className="setup-icon">🎬</span>
            <h3>New Recording</h3>
            <button className="close-btn" onClick={onClose}>✕</button>
          </div>

          {error && <div className="setup-error">{error}</div>}

          <div className="setup-panel-body">
            <div className="setup-field">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Recording title..."
                autoFocus
              />
            </div>

            {/* Recording Mode Selection */}
            <div className="recording-mode-section">
              <label className="section-label">What to record</label>
              <div className="mode-options">
                <button 
                  className={`mode-btn ${recordingMode === 'screen-camera' ? 'active' : ''}`}
                  onClick={() => { setScreenEnabled(true); setCameraEnabled(true); }}
                >
                  <span className="mode-icon">🖥️📹</span>
                  <span className="mode-text">Screen + Camera</span>
                </button>
                <button 
                  className={`mode-btn ${recordingMode === 'screen-only' ? 'active' : ''}`}
                  onClick={() => { setScreenEnabled(true); setCameraEnabled(false); }}
                >
                  <span className="mode-icon">🖥️</span>
                  <span className="mode-text">Screen Only</span>
                </button>
                <button 
                  className={`mode-btn ${recordingMode === 'camera-only' ? 'active' : ''}`}
                  onClick={() => { setScreenEnabled(false); setCameraEnabled(true); }}
                >
                  <span className="mode-icon">📹</span>
                  <span className="mode-text">Camera Only</span>
                </button>
              </div>
            </div>

            {/* Audio Toggle */}
            <div className="audio-toggle-section">
              <button 
                className={`audio-toggle-btn ${audioEnabled ? 'active' : ''}`}
                onClick={() => setAudioEnabled(!audioEnabled)}
              >
                {audioEnabled ? '🎤' : '🔇'} 
                <span>{audioEnabled ? 'Microphone On' : 'Microphone Off'}</span>
              </button>
            </div>

            {/* Frame Size Selection (only for camera-only mode) */}
            {recordingMode === 'camera-only' && (
              <div className="frame-size-section">
                <label className="section-label">Video Size</label>
                <div className="frame-size-options">
                  {/* Facebook Presets */}
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Facebook Square' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Facebook Square', width: 1080, height: 1080 })}
                  >
                    <span className="frame-size-label">Facebook</span>
                    <span className="frame-size-desc">Square 1080×1080</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Facebook Landscape' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Facebook Landscape', width: 1280, height: 720 })}
                  >
                    <span className="frame-size-label">Facebook</span>
                    <span className="frame-size-desc">Landscape 1280×720</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Facebook Portrait' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Facebook Portrait', width: 720, height: 1280 })}
                  >
                    <span className="frame-size-label">Facebook</span>
                    <span className="frame-size-desc">Portrait 720×1280</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Facebook Stories' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Facebook Stories', width: 1080, height: 1920 })}
                  >
                    <span className="frame-size-label">Facebook</span>
                    <span className="frame-size-desc">Stories 1080×1920</span>
                  </button>

                  {/* Instagram Presets */}
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Instagram Square' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Instagram Square', width: 1080, height: 1080 })}
                  >
                    <span className="frame-size-label">Instagram</span>
                    <span className="frame-size-desc">Square 1080×1080</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Instagram Landscape' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Instagram Landscape', width: 1080, height: 566 })}
                  >
                    <span className="frame-size-label">Instagram</span>
                    <span className="frame-size-desc">Landscape 1080×566</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Instagram Portrait' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Instagram Portrait', width: 1080, height: 1350 })}
                  >
                    <span className="frame-size-label">Instagram</span>
                    <span className="frame-size-desc">Portrait 1080×1350</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'Instagram Reels' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'Instagram Reels', width: 1080, height: 1920 })}
                  >
                    <span className="frame-size-label">Instagram</span>
                    <span className="frame-size-desc">Reels 1080×1920</span>
                  </button>

                  {/* LinkedIn Presets */}
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'LinkedIn Square' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'LinkedIn Square', width: 1080, height: 1080 })}
                  >
                    <span className="frame-size-label">LinkedIn</span>
                    <span className="frame-size-desc">Square 1080×1080</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'LinkedIn Landscape' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'LinkedIn Landscape', width: 1920, height: 1080 })}
                  >
                    <span className="frame-size-label">LinkedIn</span>
                    <span className="frame-size-desc">Landscape 1920×1080</span>
                  </button>
                  <button 
                    className={`frame-size-btn ${frameSize.name === 'LinkedIn Portrait' ? 'active' : ''}`}
                    onClick={() => setFrameSize({ name: 'LinkedIn Portrait', width: 1080, height: 1920 })}
                  >
                    <span className="frame-size-label">LinkedIn</span>
                    <span className="frame-size-desc">Portrait 1080×1920</span>
                  </button>
                </div>
              </div>
            )}

            <div className="setup-info">
              <span>💡</span>
              <p>
                {screenEnabled 
                  ? 'You\'ll be asked to select a screen/window to share first.' 
                  : 'Camera-only recording, no screen sharing required.'}
              </p>
            </div>

            <div className="privacy-select">
              <select 
                value={privacyMode} 
                onChange={(e) => setPrivacyMode(e.target.value as any)}
              >
                <option value="public">🌐 Public</option>
                <option value="comment_access">💬 Comments allowed</option>
                <option value="private">🔒 Private</option>
                <option value="password">🔑 Password protected</option>
              </select>
            </div>

            {privacyMode === 'password' && (
              <div className="setup-field">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password..."
                />
              </div>
            )}

            <button className="start-btn" onClick={handleStartRecording}>
              <span className="rec-dot-pulse"></span>
              Start Recording
            </button>
          </div>
        </div>
        </>
      )}

      {/* Permissions Step */}
      {step === 'permissions' && (
        <div className="permissions-overlay">
          <div className="permissions-card">
            <div className="permissions-spinner"></div>
            <h3>{permissionStatus}</h3>
            <p>Please grant access when prompted</p>
          </div>
        </div>
      )}

      {/* Countdown Overlay */}
      {step === 'countdown' && (
        <div className="countdown-overlay">
          <div className="countdown-number">{countdown}</div>
          <p>Recording starts in...</p>
        </div>
      )}

      {/* Preview Panel - Review before saving */}
      {step === 'preview' && previewUrl && (
        <div className="recording-preview-panel">
          <div className="preview-panel-header">
            <span>🎬</span>
            <h3>Review Your Recording</h3>
            {editedBlob && <span className="edited-badge">✂️ Edited</span>}
          </div>

          <div className="preview-video-container">
            <video 
              ref={previewVideoRef}
              src={previewUrl}
              controls
              autoPlay
              playsInline
            />
          </div>

          <div className="preview-info">
            <div className="preview-title">
              <span>📹</span>
              <strong>{title}</strong>
            </div>
            <div className="preview-meta">
              <span>⏱️ {editedDuration > 0 ? formatTime(editedDuration) : formatTime(recordingTime)}</span>
              <span>📦 {(editedBlob || blob) ? formatSize((editedBlob || blob)!.size) : '0 KB'}</span>
              <span>{privacyMode === 'public' ? '🌐' : privacyMode === 'private' ? '🔒' : privacyMode === 'password' ? '🔑' : '💬'} {privacyMode}</span>
            </div>
          </div>

          {error && <div className="setup-error">{error}</div>}

          <div className="preview-actions">
            <button className="discard-btn" onClick={handleDiscard}>
              🗑️ Discard
            </button>
            <button className="edit-btn" onClick={handleOpenEditor}>
              ✂️ Edit
            </button>
            <button className="secondary-btn" onClick={handleRecordAgain}>
              🔄 Again
            </button>
            <button className="primary-btn" onClick={handleSave}>
              ✅ Save
            </button>
          </div>
        </div>
      )}

      {/* Video Editor */}
      {step === 'editing' && blob && (
        <VideoEditor
          videoBlob={editedBlob || blob}
          onSave={handleEditorSave}
          onCancel={handleEditorCancel}
          formatTime={formatTime}
        />
      )}

      {/* Saving/Uploading Panel */}
      {step === 'saving' && (
        <div className="recording-save-panel">
          <div className="save-panel-header">
            <span>📤</span>
            <h3>Uploading...</h3>
          </div>

          <div className="save-panel-info">
            <p><strong>{title}</strong></p>
            <p>Duration: {formatTime(recordingTime)}</p>
          </div>

          <div className="upload-status">
            <div className="upload-bar">
              <div className="upload-fill" style={{ width: `${uploadProgress}%` }}></div>
            </div>
            <p>{uploadProgress}% uploaded</p>
          </div>
        </div>
      )}

      {/* Render floating elements in a portal to ensure they're always on top */}
      {createPortal(floatingElements, document.body)}
    </>
  )
}
