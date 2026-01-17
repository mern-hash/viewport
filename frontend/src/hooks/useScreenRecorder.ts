import { useState, useRef, useCallback } from 'react'
// @ts-ignore - RecordRTC doesn't have perfect TypeScript definitions
import RecordRTC from 'recordrtc'

interface RecordingState {
  isRecording: boolean
  isPaused: boolean
  recordingTime: number
  screenStream: MediaStream | null
  cameraStream: MediaStream | null
  blob: Blob | null
  streamsReady: boolean
}

interface RecordingOptions {
  audio: boolean
  video: boolean
  screen: boolean
  screenSource?: 'screen' | 'window' | 'tab'
  frameSize?: { width: number; height: number }
}

export function useScreenRecorder() {
  const [state, setState] = useState<RecordingState>({
    isRecording: false,
    isPaused: false,
    recordingTime: 0,
    screenStream: null,
    cameraStream: null,
    blob: null,
    streamsReady: false,
  })

  const recordRTCRef = useRef<RecordRTC | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const dataRequestIntervalRef = useRef<number | null>(null)
  const allTracksRef = useRef<MediaStreamTrack[]>([])
  const recordingTimeRef = useRef<number>(0)
  const recordingStartTimeRef = useRef<number>(0)
  const lastChunkTimeRef = useRef<number>(0)
  const chunkCountRef = useRef<number>(0)
  const streamsRef = useRef<{
    screenStream: MediaStream | null
    cameraStream: MediaStream | null
    audioStream: MediaStream | null
    recordingStream: MediaStream | null
  }>({
    screenStream: null,
    cameraStream: null,
    audioStream: null,
    recordingStream: null,
  })
  const optionsRef = useRef<RecordingOptions | null>(null)

  // Step 1: Request permissions and get streams (but don't start recording yet)
  const requestPermissions = useCallback(
    async (options: RecordingOptions) => {
      try {
        let screenStream: MediaStream | null = null
        let cameraStream: MediaStream | null = null
        let audioStream: MediaStream | null = null

        optionsRef.current = options

        // Get screen stream if requested
        if (options.screen) {
          screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: {
              displaySurface: options.screenSource || 'screen',
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            } as any,
            audio: options.audio,
          })

          // If audio is needed and screen capture doesn't provide it, get microphone
          if (options.audio && !screenStream.getAudioTracks().length) {
            try {
              audioStream = await navigator.mediaDevices.getUserMedia({ audio: true })
            } catch (e) {
              console.warn('Could not get microphone access:', e)
            }
          }
        } else if (options.audio) {
          // No screen sharing, just get microphone
          try {
            audioStream = await navigator.mediaDevices.getUserMedia({ audio: true })
          } catch (e) {
            console.warn('Could not get microphone access:', e)
          }
        }

        // Get camera stream if needed
        if (options.video) {
          try {
            // Determine video constraints based on mode and frame size
            let videoConstraints: MediaTrackConstraints
            
            if (options.screen) {
              // Screen recording: use small camera overlay size
              videoConstraints = {
                width: { ideal: 320 },
                height: { ideal: 240 },
                frameRate: { ideal: 30 },
              }
            } else if (options.frameSize) {
              // Camera-only: use selected frame size
              // Adjust frame rate based on resolution for better performance
              const maxFrameRate = options.frameSize.width * options.frameSize.height > 1920 * 1080 
                ? 24 // Lower frame rate for 1080p+ to prevent lag
                : 30
              
              videoConstraints = {
                width: { ideal: options.frameSize.width, max: options.frameSize.width },
                height: { ideal: options.frameSize.height, max: options.frameSize.height },
                frameRate: { ideal: maxFrameRate, max: maxFrameRate },
                // Enable hardware acceleration hints
                facingMode: 'user',
              }
            } else {
              // Default fallback
              videoConstraints = {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 30 },
              }
            }
            
            cameraStream = await navigator.mediaDevices.getUserMedia({ 
              video: videoConstraints
            })
          } catch (e) {
            console.warn('Could not get camera access:', e)
          }
        }

        // Store streams for later use
        streamsRef.current = {
          screenStream,
          cameraStream,
          audioStream,
          recordingStream: null,
        }

        // Store all tracks for cleanup
        allTracksRef.current = [
          ...(screenStream?.getTracks() || []),
          ...(cameraStream?.getTracks() || []),
          ...(audioStream?.getTracks() || []),
        ]

        setState(prev => ({
          ...prev,
          screenStream,
          cameraStream,
          streamsReady: true,
        }))

        return { screenStream, cameraStream, audioStream }
      } catch (error) {
        console.error('Error getting permissions:', error)
        throw error
      }
    },
    []
  )

  // Step 2: Actually start the recording (call this AFTER countdown)
  const startRecording = useCallback(
    async (options?: RecordingOptions) => {
      try {
        // If options provided, request permissions first
        if (options) {
          await requestPermissions(options)
        }

        const { screenStream, cameraStream, audioStream } = streamsRef.current
        const opts = options || optionsRef.current

        if (!opts) {
          throw new Error('No recording options provided')
        }

        // Build combined stream for recording
        const tracks: MediaStreamTrack[] = []
        
        if (screenStream) {
          tracks.push(...screenStream.getVideoTracks())
          tracks.push(...screenStream.getAudioTracks())
        } else if (cameraStream) {
          // Camera-only mode: use camera video
          tracks.push(...cameraStream.getVideoTracks())
        }

        if (audioStream) {
          tracks.push(...audioStream.getAudioTracks())
        }

        if (tracks.length === 0) {
          throw new Error('No media tracks available for recording')
        }

        const recordingStream = new MediaStream(tracks)
        streamsRef.current.recordingStream = recordingStream

        // Optimize RecordRTC settings for better performance and reliability
        const frameSize = opts?.frameSize
        
        // Calculate bitrate based on resolution
        const videoBitsPerSecond = frameSize 
          ? Math.min(frameSize.width * frameSize.height * 1.0, 4000000) // Max 4 Mbps
          : 2500000 // Default 2.5 Mbps for screen recording

        // RecordRTC options
        const recordRTCOptions = {
          type: 'video',
          mimeType: 'video/webm;codecs=vp9',
          videoBitsPerSecond,
          audioBitsPerSecond: 128000, // 128 kbps for audio
          timeSlice: 100, // 100ms chunks for better data collection
          // RecordRTC handles chunks internally and provides better memory management
          disableLogs: true,
          // Enable automatic chunk management
          getNativeBlob: false,
        }

        // Try VP9 first, fall back to VP8
        if (!MediaRecorder.isTypeSupported(recordRTCOptions.mimeType)) {
          recordRTCOptions.mimeType = 'video/webm;codecs=vp8'
        }
        if (!MediaRecorder.isTypeSupported(recordRTCOptions.mimeType)) {
          recordRTCOptions.mimeType = 'video/webm'
        }

        chunksRef.current = []
        recordingStartTimeRef.current = Date.now()
        lastChunkTimeRef.current = recordingStartTimeRef.current
        chunkCountRef.current = 0

        // Create RecordRTC instance
        // RecordRTC can be called as a function or constructor
        // @ts-ignore - RecordRTC typing
        const recordRTC = new (RecordRTC as any)(recordingStream, recordRTCOptions)

        // RecordRTC provides better chunk management via ondataavailable callback
        // We'll track chunks for logging purposes
        let lastChunkTime = Date.now()
        const chunkTrackingInterval = setInterval(() => {
          const now = Date.now()
          const elapsed = recordingStartTimeRef.current > 0 ? (now - recordingStartTimeRef.current) / 1000 : 0
          const timeSinceLastChunk = lastChunkTime > 0 ? (now - lastChunkTime) / 1000 : 0
          chunkCountRef.current++
          
          // #region agent log
          fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:245',message:'RecordRTC chunk tracking',data:{elapsed:elapsed.toFixed(3),timeSinceLastChunk:timeSinceLastChunk.toFixed(3),chunkCount:chunkCountRef.current},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
          
          // Log if gap is detected (especially around 37-39 seconds where lag was reported)
          if (timeSinceLastChunk > 0.15 && elapsed >= 37 && elapsed <= 39) {
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:259',message:'GAP DETECTED in 37-39s range (RecordRTC)',data:{elapsed:elapsed.toFixed(3),gapSize:timeSinceLastChunk.toFixed(3),chunkCount:chunkCountRef.current,memoryUsage:performance.memory?performance.memory.usedJSHeapSize:0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
            // #endregion
          }
          
          // Log memory usage around 37-39 seconds to detect memory pressure
          if (elapsed >= 36.5 && elapsed <= 39.5 && chunkCountRef.current % 10 === 0) {
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:267',message:'Memory check in 37-39s range (RecordRTC)',data:{elapsed:elapsed.toFixed(3),chunkCount:chunkCountRef.current,memoryUsage:performance.memory?performance.memory.usedJSHeapSize:0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
            // #endregion
          }
          
          lastChunkTime = now
        }, 100) // Track every 100ms

        recordRTCRef.current = recordRTC
        recordingTimeRef.current = 0

        // NOW start recording (after countdown)
        // RecordRTC handles chunk management internally with better memory management
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:280',message:'RecordRTC.startRecording called',data:{timeSlice:100,mimeType:recordRTCOptions.mimeType,bitrate:videoBitsPerSecond},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'D'})}).catch(()=>{});
        // #endregion
        recordRTC.startRecording()

        // Store chunk tracking interval for cleanup
        if (!dataRequestIntervalRef.current) {
          dataRequestIntervalRef.current = chunkTrackingInterval as unknown as number
        }

        // Start timer - update less frequently to reduce re-renders
        timerRef.current = window.setInterval(() => {
          recordingTimeRef.current += 1
          // Only update state every second to reduce re-renders
          setState((prev) => ({ ...prev, recordingTime: recordingTimeRef.current }))
        }, 1000)

        setState(prev => ({
          ...prev,
          isRecording: true,
          isPaused: false,
          recordingTime: 0,
          blob: null,
        }))
      } catch (error) {
        console.error('Error starting recording:', error)
        throw error
      }
    },
    [requestPermissions]
  )

  const pauseRecording = useCallback(() => {
    if (recordRTCRef.current && state.isRecording && !state.isPaused) {
      try {
        recordRTCRef.current.pauseRecording()
      } catch (e) {
        console.warn('Could not pause recording:', e)
      }
      
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
      // Pause chunk tracking interval when paused
      if (dataRequestIntervalRef.current) {
        clearInterval(dataRequestIntervalRef.current)
        dataRequestIntervalRef.current = null
      }
      setState((prev) => ({ ...prev, isPaused: true }))
    }
  }, [state.isRecording, state.isPaused])

  const resumeRecording = useCallback(() => {
    if (recordRTCRef.current && state.isRecording && state.isPaused) {
      try {
        recordRTCRef.current.resumeRecording()
      } catch (e) {
        console.warn('Could not resume recording:', e)
      }
      
      // Restart chunk tracking interval
      if (!dataRequestIntervalRef.current) {
        const chunkTrackingInterval = setInterval(() => {
          const now = Date.now()
          const elapsed = recordingStartTimeRef.current > 0 ? (now - recordingStartTimeRef.current) / 1000 : 0
          chunkCountRef.current++
          lastChunkTimeRef.current = now
          
          // #region agent log
          fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:405',message:'RecordRTC chunk tracking (resumed)',data:{elapsed:elapsed.toFixed(3),chunkCount:chunkCountRef.current},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
        }, 100)
        dataRequestIntervalRef.current = chunkTrackingInterval as unknown as number
      }
      
      timerRef.current = window.setInterval(() => {
        recordingTimeRef.current += 1
        setState((prev) => ({ ...prev, recordingTime: recordingTimeRef.current }))
      }, 1000)
      setState((prev) => ({ ...prev, isPaused: false }))
    }
  }, [state.isRecording, state.isPaused])

  const stopRecording = useCallback(() => {
    if (recordRTCRef.current && state.isRecording) {
      const totalDuration = recordingStartTimeRef.current > 0 ? (Date.now() - recordingStartTimeRef.current) / 1000 : 0
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:425',message:'stopRecording called (RecordRTC)',data:{recordingTime:recordingTimeRef.current,totalDuration:totalDuration.toFixed(3),chunkCount:chunkCountRef.current},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'F'})}).catch(()=>{});
      // #endregion
      
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
      if (dataRequestIntervalRef.current) {
        clearInterval(dataRequestIntervalRef.current)
        dataRequestIntervalRef.current = null
      }
      
      // RecordRTC provides the blob via callback
      recordRTCRef.current.stopRecording(() => {
        const blob = recordRTCRef.current?.getBlob()
        
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/08f125df-464e-4bf4-8b3a-fb7eda44a0a9',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useScreenRecorder.ts:440',message:'RecordRTC.stopRecording callback',data:{blobSize:blob?.size||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'F'})}).catch(()=>{});
        // #endregion
        
        if (blob && blob.size > 0) {
          setState((prev) => ({
            ...prev,
            blob,
            isRecording: false,
            isPaused: false,
            streamsReady: false,
          }))
        } else {
          console.error('Recording produced empty blob')
          setState((prev) => ({
            ...prev,
            isRecording: false,
            isPaused: false,
            streamsReady: false,
          }))
        }
        
        // Stop all tracks
        allTracksRef.current.forEach((track) => track.stop())
        allTracksRef.current = []
        chunksRef.current = []
      })
    }
  }, [state.isRecording])

  const cancelRecording = useCallback(() => {
    // Stop RecordRTC without creating a blob
    if (recordRTCRef.current) {
      try {
        recordRTCRef.current.stopRecording()
      } catch (e) {
        // Ignore errors
      }
    }
    // Stop all tracks without creating a blob
    allTracksRef.current.forEach((track) => track.stop())
    allTracksRef.current = []
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (dataRequestIntervalRef.current) {
      clearInterval(dataRequestIntervalRef.current)
      dataRequestIntervalRef.current = null
    }
    streamsRef.current = {
      screenStream: null,
      cameraStream: null,
      audioStream: null,
      recordingStream: null,
    }
    setState({
      isRecording: false,
      isPaused: false,
      recordingTime: 0,
      screenStream: null,
      cameraStream: null,
      blob: null,
      streamsReady: false,
    })
  }, [])

  const resetRecording = useCallback(() => {
    if (recordRTCRef.current) {
      try {
        recordRTCRef.current.stopRecording()
      } catch (e) {}
    }
    allTracksRef.current.forEach((track) => track.stop())
    allTracksRef.current = []
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (dataRequestIntervalRef.current) {
      clearInterval(dataRequestIntervalRef.current)
      dataRequestIntervalRef.current = null
    }
    chunksRef.current = []
    recordingTimeRef.current = 0
    streamsRef.current = {
      screenStream: null,
      cameraStream: null,
      audioStream: null,
      recordingStream: null,
    }
    setState({
      isRecording: false,
      isPaused: false,
      recordingTime: 0,
      screenStream: null,
      cameraStream: null,
      blob: null,
      streamsReady: false,
    })
  }, [])

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  return {
    ...state,
    requestPermissions,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelRecording,
    resetRecording,
    formatTime,
  }
}
