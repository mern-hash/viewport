import { useState, useEffect, useRef } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/esm/Page/AnnotationLayer.css'
import 'react-pdf/dist/esm/Page/TextLayer.css'
import './ContentThumbnail.css'

// Set PDF.js worker
const pdfWorkerUrl = import.meta.env.VITE_PDF_WORKER_CDN || 
  `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface ContentThumbnailProps {
  type: 'video' | 'document'
  url: string | null
  className?: string
}

export default function ContentThumbnail({ type, url, className = '' }: ContentThumbnailProps) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pdfContainerRef = useRef<HTMLDivElement>(null)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  const thumbnailGeneratedRef = useRef(false)

  useEffect(() => {
    // Reset state when URL or type changes
    setThumbnailUrl(null)
    setError(false)
    setLoading(true)
    thumbnailGeneratedRef.current = false

    if (!url) {
      setError(true)
      setLoading(false)
      return
    }

    if (type === 'video') {
      // Use setTimeout to ensure refs are attached
      const timer = setTimeout(() => {
        generateVideoThumbnail()
      }, 100)

      return () => {
        clearTimeout(timer)
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current)
          timeoutRef.current = null
        }
        // Cleanup: remove event listeners and reset video
        if (videoRef.current) {
          const video = videoRef.current
          video.removeEventListener('loadeddata', handleVideoLoaded)
          video.removeEventListener('seeked', captureVideoFrame)
          video.removeEventListener('error', handleVideoError)
          video.removeEventListener('loadedmetadata', handleVideoMetadata)
          video.removeEventListener('canplay', handleVideoCanPlay)
          video.src = ''
          video.load()
        }
      }
    } else if (type === 'document') {
      generateDocumentThumbnail()
    }
  }, [type, url])

  const handleVideoLoaded = () => {
    if (!videoRef.current) return
    try {
      videoRef.current.currentTime = 0.5 // Capture frame at 0.5 seconds
    } catch (e) {
      console.warn('Failed to seek video, capturing current frame:', e)
      captureVideoFrame()
    }
  }

  const handleVideoMetadata = () => {
    if (!videoRef.current) return
    // Try to capture at 0.5 seconds
    try {
      videoRef.current.currentTime = 0.5
    } catch (e) {
      // If seeking fails, capture at current time
      captureVideoFrame()
    }
  }

  const handleVideoError = (e: Event) => {
    console.error('Video thumbnail error:', e)
    setError(true)
    setLoading(false)
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }

  const handleVideoCanPlay = () => {
    if (!videoRef.current) return
    // Fallback: if seeked doesn't fire, try capturing after canplay
    if (!thumbnailUrl && videoRef.current.readyState >= 2) {
      setTimeout(() => {
        if (!thumbnailUrl && videoRef.current) {
          captureVideoFrame()
        }
      }, 100)
    }
  }

  const generateVideoThumbnail = () => {
    if (!videoRef.current || !canvasRef.current) {
      console.warn('Video or canvas ref not ready')
      setError(true)
      setLoading(false)
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current

    // Add event listeners
    video.addEventListener('loadedmetadata', handleVideoMetadata)
    video.addEventListener('loadeddata', handleVideoLoaded)
    video.addEventListener('seeked', captureVideoFrame)
    video.addEventListener('error', handleVideoError)
    video.addEventListener('canplay', handleVideoCanPlay)

    // Set a timeout in case video doesn't load
    timeoutRef.current = setTimeout(() => {
      if (!thumbnailGeneratedRef.current) {
        console.warn('Video thumbnail generation timeout')
        setError(true)
        setLoading(false)
      }
    }, 10000) // 10 second timeout

    // Set video source with crossOrigin for CORS
    video.crossOrigin = 'anonymous'
    video.preload = 'metadata'
    video.src = url || ''
    video.load()
  }

  const captureVideoFrame = () => {
    if (!videoRef.current || !canvasRef.current) return

    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    if (!ctx) {
      console.error('Failed to get canvas context')
      setError(true)
      setLoading(false)
      return
    }

    // Check if video is ready
    if (video.readyState < 2) {
      console.warn('Video not ready, readyState:', video.readyState)
      return
    }

    // Calculate aspect ratio
    const videoAspect = video.videoWidth / video.videoHeight
    const targetWidth = 256
    const targetHeight = Math.round(targetWidth / videoAspect)

    // Set canvas size
    canvas.width = targetWidth
    canvas.height = targetHeight

    try {
      // Draw video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

      // Convert to data URL
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
      setThumbnailUrl(dataUrl)
      setLoading(false)
      thumbnailGeneratedRef.current = true
      
      // Clear timeout since we succeeded
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
    } catch (e) {
      console.error('Error capturing video frame:', e)
      setError(true)
      setLoading(false)
    }
  }

  const generateDocumentThumbnail = () => {
    // PDF will be rendered directly by the Document component
    setLoading(true)
  }

  const onDocumentLoadSuccess = () => {
    // PDF loaded, now wait for page to render
    setTimeout(() => {
      if (!pdfContainerRef.current) {
        setError(true)
        setLoading(false)
        return
      }

      const canvas = pdfContainerRef.current.querySelector('canvas')
      if (canvas) {
        // Create a thumbnail from the rendered canvas
        const thumbnailCanvas = document.createElement('canvas')
        const ctx = thumbnailCanvas.getContext('2d')
        if (!ctx) {
          setError(true)
          setLoading(false)
          return
        }

        thumbnailCanvas.width = 256
        thumbnailCanvas.height = (canvas.height / canvas.width) * 256

        ctx.drawImage(canvas, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height)
        const dataUrl = thumbnailCanvas.toDataURL('image/jpeg', 0.8)
        setThumbnailUrl(dataUrl)
        setLoading(false)
      } else {
        setError(true)
        setLoading(false)
      }
    }, 500) // Give PDF.js time to render
  }

  if (error) {
    return (
      <div className={`content-thumbnail error ${className}`}>
        <span className="thumb-icon">
          {type === 'video' ? '🎬' : '📄'}
        </span>
      </div>
    )
  }

  if (type === 'video') {
    return (
      <div className={`content-thumbnail video ${className}`}>
        {loading && !thumbnailUrl && (
          <div className="thumbnail-skeleton">
            <div className="skeleton-shimmer"></div>
            <span className="thumb-icon">🎬</span>
          </div>
        )}
        {thumbnailUrl ? (
          <img 
            src={thumbnailUrl} 
            alt="Video thumbnail" 
            className="thumbnail-image"
            onLoad={() => setLoading(false)}
            onError={() => {
              setError(true)
              setLoading(false)
            }}
          />
        ) : (
          <>
            <video
              ref={videoRef}
              className="thumbnail-video"
              preload="metadata"
              muted
              playsInline
              crossOrigin="anonymous"
              style={{ display: 'none' }}
            />
            <canvas
              ref={canvasRef}
              style={{ display: 'none' }}
            />
          </>
        )}
      </div>
    )
  }

  // Document thumbnail
  return (
    <div className={`content-thumbnail document ${className}`}>
      {loading && !thumbnailUrl && (
        <div className="thumbnail-skeleton">
          <div className="skeleton-shimmer"></div>
          <span className="thumb-icon">📄</span>
        </div>
      )}
      {thumbnailUrl ? (
        <img 
          src={thumbnailUrl} 
          alt="Document thumbnail" 
          className="thumbnail-image"
        />
      ) : (
        <div ref={pdfContainerRef} className="thumbnail-pdf-container">
          <Document
            file={url}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={() => {
              setError(true)
              setLoading(false)
            }}
            loading={<div className="thumbnail-skeleton"><div className="skeleton-shimmer"></div><span className="thumb-icon">📄</span></div>}
            error={<div className="thumbnail-error"><span className="thumb-icon">📄</span></div>}
          >
            <Page
              pageNumber={1}
              width={256}
              renderTextLayer={false}
              renderAnnotationLayer={false}
            />
          </Document>
        </div>
      )}
    </div>
  )
}
