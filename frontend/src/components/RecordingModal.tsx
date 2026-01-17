import { useState, useRef, useEffect } from 'react'
import { useScreenRecorder } from '../hooks/useScreenRecorder'
import { uploadVideo } from '../services/uploadService'
import { api } from '../services/api'
import './RecordingModal.css'

interface RecordingModalProps {
  onClose: () => void
  onComplete: () => void
}

export default function RecordingModal({ onClose, onComplete }: RecordingModalProps) {
  const [title, setTitle] = useState('')
  const [privacyMode, setPrivacyMode] = useState<'public' | 'private' | 'comment_access' | 'password'>('public')
  const [password, setPassword] = useState('')
  const [screenSource, setScreenSource] = useState<'screen' | 'window' | 'tab'>('screen')
  const [audioEnabled, setAudioEnabled] = useState(true)
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const [cameraPosition, setCameraPosition] = useState({ x: 20, y: 20 })
  const [isDragging, setIsDragging] = useState(false)
  const [step, setStep] = useState<'setup' | 'recording' | 'preview'>('setup')
  
  const screenVideoRef = useRef<HTMLVideoElement>(null)
  const cameraVideoRef = useRef<HTMLVideoElement>(null)
  const previewVideoRef = useRef<HTMLVideoElement>(null)
  const dragStartRef = useRef({ x: 0, y: 0 })

  const {
    isRecording,
    isPaused,
    recordingTime,
    screenStream,
    cameraStream,
    blob,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetRecording,
    formatTime,
  } = useScreenRecorder()

  // Connect video elements to streams
  useEffect(() => {
    if (screenVideoRef.current && screenStream) {
      screenVideoRef.current.srcObject = screenStream
    }
  }, [screenStream])

  useEffect(() => {
    if (cameraVideoRef.current && cameraStream) {
      cameraVideoRef.current.srcObject = cameraStream
    }
  }, [cameraStream])

  useEffect(() => {
    if (previewVideoRef.current && blob) {
      previewVideoRef.current.src = URL.createObjectURL(blob)
    }
  }, [blob])

  // Update step based on state
  useEffect(() => {
    if (isRecording) {
      setStep('recording')
    } else if (blob) {
      setStep('preview')
    } else {
      setStep('setup')
    }
  }, [isRecording, blob])

  const handleStart = async () => {
    if (!title.trim()) {
      setError('Please enter a title for your recording')
      return
    }
    
    try {
      setError('')
      await startRecording({
        audio: audioEnabled,
        video: cameraEnabled,
        screen: true,
        screenSource,
      })
    } catch (err: any) {
      setError(err.message || 'Failed to start recording. Please allow screen and camera access.')
    }
  }

  const handleStop = () => {
    stopRecording()
  }

  const handleSave = async () => {
    if (!blob || !title.trim()) {
      setError('Please provide a title and complete the recording')
      return
    }

    if (privacyMode === 'password' && !password.trim()) {
      setError('Password is required for password-protected content')
      return
    }

    setUploading(true)
    setError('')

    try {
      const fileName = `${title.replace(/\s+/g, '_')}.webm`
      const storagePath = await uploadVideo(blob, fileName, (progress) => {
        setUploadProgress(progress)
      })

      await api.post('/content', {
        type: 'video',
        title: title.trim(),
        privacy_mode: privacyMode,
        password: privacyMode === 'password' ? password : undefined,
        storage_path: storagePath,
        size: blob.size,
        mime_type: 'video/webm',
      })

      onComplete()
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to save recording')
    } finally {
      setUploading(false)
    }
  }

  const handleCancel = () => {
    if (isRecording) {
      resetRecording()
    }
    onClose()
  }

  const handleRecordAgain = () => {
    resetRecording()
    setStep('setup')
  }

  // Camera drag handlers
  const handleCameraDragStart = (e: React.MouseEvent) => {
    setIsDragging(true)
    dragStartRef.current = {
      x: e.clientX - cameraPosition.x,
      y: e.clientY - cameraPosition.y,
    }
  }

  const handleCameraDrag = (e: React.MouseEvent) => {
    if (!isDragging) return
    setCameraPosition({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    })
  }

  const handleCameraDragEnd = () => {
    setIsDragging(false)
  }

  return (
    <div 
      className="recording-modal-overlay" 
      onClick={handleCancel}
      onMouseMove={handleCameraDrag}
      onMouseUp={handleCameraDragEnd}
    >
      <div className="recording-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Setup Step */}
        {step === 'setup' && (
          <div className="recording-setup-screen">
            <div className="setup-header">
              <div className="setup-icon">🎬</div>
              <h2>New Recording</h2>
              <p>Record your screen with optional camera and audio</p>
            </div>

            {error && <div className="recording-error">{error}</div>}

            <div className="setup-form">
              <div className="setup-field">
                <label>Recording Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter a title for your recording"
                  autoFocus
                />
              </div>

              <div className="setup-options">
                <div className="setup-field">
                  <label>What to Record</label>
                  <div className="source-options">
                    <button 
                      className={`source-btn ${screenSource === 'screen' ? 'active' : ''}`}
                      onClick={() => setScreenSource('screen')}
                    >
                      <span className="source-icon">🖥️</span>
                      <span>Entire Screen</span>
                    </button>
                    <button 
                      className={`source-btn ${screenSource === 'window' ? 'active' : ''}`}
                      onClick={() => setScreenSource('window')}
                    >
                      <span className="source-icon">🪟</span>
                      <span>Window</span>
                    </button>
                    <button 
                      className={`source-btn ${screenSource === 'tab' ? 'active' : ''}`}
                      onClick={() => setScreenSource('tab')}
                    >
                      <span className="source-icon">📑</span>
                      <span>Browser Tab</span>
                    </button>
                  </div>
                </div>

                <div className="toggle-options">
                  <label className={`toggle-option ${cameraEnabled ? 'enabled' : ''}`}>
                    <span className="toggle-icon">{cameraEnabled ? '📹' : '📷'}</span>
                    <span className="toggle-label">Camera</span>
                    <div className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={cameraEnabled}
                        onChange={(e) => setCameraEnabled(e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </div>
                  </label>

                  <label className={`toggle-option ${audioEnabled ? 'enabled' : ''}`}>
                    <span className="toggle-icon">{audioEnabled ? '🎤' : '🔇'}</span>
                    <span className="toggle-label">Microphone</span>
                    <div className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={audioEnabled}
                        onChange={(e) => setAudioEnabled(e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="setup-field">
                <label>Privacy</label>
                <div className="privacy-grid">
                  <button 
                    className={`privacy-btn ${privacyMode === 'public' ? 'active' : ''}`}
                    onClick={() => setPrivacyMode('public')}
                  >
                    <span>🌐</span>
                    <strong>Public</strong>
                    <small>Anyone can view</small>
                  </button>
                  <button 
                    className={`privacy-btn ${privacyMode === 'comment_access' ? 'active' : ''}`}
                    onClick={() => setPrivacyMode('comment_access')}
                  >
                    <span>💬</span>
                    <strong>Comments</strong>
                    <small>View & comment</small>
                  </button>
                  <button 
                    className={`privacy-btn ${privacyMode === 'private' ? 'active' : ''}`}
                    onClick={() => setPrivacyMode('private')}
                  >
                    <span>🔒</span>
                    <strong>Private</strong>
                    <small>View only</small>
                  </button>
                  <button 
                    className={`privacy-btn ${privacyMode === 'password' ? 'active' : ''}`}
                    onClick={() => setPrivacyMode('password')}
                  >
                    <span>🔑</span>
                    <strong>Password</strong>
                    <small>Protected</small>
                  </button>
                </div>
              </div>

              {privacyMode === 'password' && (
                <div className="setup-field">
                  <label>Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                  />
                </div>
              )}
            </div>

            <div className="setup-actions">
              <button className="btn-secondary" onClick={handleCancel}>
                Cancel
              </button>
              <button className="btn-primary btn-record" onClick={handleStart}>
                <span className="record-dot"></span>
                Start Recording
              </button>
            </div>
          </div>
        )}

        {/* Recording Step - Zoom-like interface */}
        {step === 'recording' && (
          <div className="recording-live-screen">
            {/* Screen Preview */}
            <div className="screen-preview">
              <video 
                ref={screenVideoRef} 
                autoPlay 
                muted 
                playsInline
              />
              
              {/* Recording indicator */}
              <div className={`recording-badge ${isPaused ? 'paused' : ''}`}>
                <span className="rec-dot"></span>
                <span>{isPaused ? 'PAUSED' : 'REC'}</span>
                <span className="rec-time">{formatTime(recordingTime)}</span>
              </div>

              {/* Camera Picture-in-Picture */}
              {cameraEnabled && cameraStream && (
                <div 
                  className="camera-pip"
                  style={{ 
                    right: `${cameraPosition.x}px`, 
                    bottom: `${cameraPosition.y}px`,
                    cursor: isDragging ? 'grabbing' : 'grab'
                  }}
                  onMouseDown={handleCameraDragStart}
                >
                  <video 
                    ref={cameraVideoRef} 
                    autoPlay 
                    muted 
                    playsInline
                  />
                  <div className="pip-border"></div>
                </div>
              )}
            </div>

            {/* Control Bar - Zoom style */}
            <div className="recording-control-bar">
              <div className="control-left">
                <button 
                  className={`control-btn ${audioEnabled ? '' : 'muted'}`}
                  onClick={() => setAudioEnabled(!audioEnabled)}
                  title={audioEnabled ? 'Mute' : 'Unmute'}
                >
                  <span>{audioEnabled ? '🎤' : '🔇'}</span>
                  <small>{audioEnabled ? 'Mute' : 'Unmute'}</small>
                </button>
                
                <button 
                  className={`control-btn ${cameraEnabled ? '' : 'off'}`}
                  onClick={() => setCameraEnabled(!cameraEnabled)}
                  title={cameraEnabled ? 'Stop Video' : 'Start Video'}
                >
                  <span>{cameraEnabled ? '📹' : '📷'}</span>
                  <small>{cameraEnabled ? 'Stop Video' : 'Start Video'}</small>
                </button>
              </div>

              <div className="control-center">
                {isPaused ? (
                  <button className="control-btn resume" onClick={resumeRecording}>
                    <span>▶️</span>
                    <small>Resume</small>
                  </button>
                ) : (
                  <button className="control-btn pause" onClick={pauseRecording}>
                    <span>⏸️</span>
                    <small>Pause</small>
                  </button>
                )}
              </div>

              <div className="control-right">
                <button className="control-btn stop" onClick={handleStop}>
                  <span>⏹️</span>
                  <small>End Recording</small>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Preview Step */}
        {step === 'preview' && (
          <div className="recording-preview-screen">
            <div className="preview-header">
              <h2>Recording Complete!</h2>
              <p>Duration: {formatTime(recordingTime)}</p>
            </div>

            {error && <div className="recording-error">{error}</div>}

            <div className="preview-video-container">
              <video 
                ref={previewVideoRef} 
                controls 
                playsInline
              />
            </div>

            <div className="preview-info">
              <div className="preview-title">
                <span className="preview-icon">🎬</span>
                <span>{title}</span>
              </div>
              <div className="preview-meta">
                <span>📁 {(blob?.size || 0 / 1024 / 1024).toFixed(2)} MB</span>
                <span>🔒 {privacyMode}</span>
              </div>
            </div>

            {uploading ? (
              <div className="upload-progress-container">
                <div className="upload-progress-bar">
                  <div 
                    className="upload-progress-fill" 
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p>Uploading... {uploadProgress}%</p>
              </div>
            ) : (
              <div className="preview-actions">
                <button className="btn-secondary" onClick={handleRecordAgain}>
                  🔄 Record Again
                </button>
                <button className="btn-primary" onClick={handleSave} disabled={!title.trim()}>
                  ✅ Save & Upload
                </button>
              </div>
            )}
          </div>
        )}

        {/* Close button */}
        <button className="modal-close-btn" onClick={handleCancel}>
          ✕
        </button>
      </div>
    </div>
  )
}
