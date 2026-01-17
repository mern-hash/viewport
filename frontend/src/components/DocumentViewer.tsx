import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import { analyticsService } from '../services/analyticsService'
import { api } from '../services/api'
import { getAnonymousId } from '../utils/anonymousId'
import ThemeToggle from './ThemeToggle'
import 'react-pdf/dist/esm/Page/AnnotationLayer.css'
import 'react-pdf/dist/esm/Page/TextLayer.css'
import './DocumentViewer.css'

// Set PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`

console.log('[DocumentViewer] PDF.js version:', pdfjs.version)
console.log('[DocumentViewer] Worker URL:', pdfjs.GlobalWorkerOptions.workerSrc)

interface Reply {
  id: string
  text: string
  viewer_name?: string
  display_name: string
  created_at: string
  viewer_id?: string
}

interface Comment {
  id: string
  viewer_name?: string
  display_name: string
  page_number?: number
  text: string
  selected_text?: string
  selection_start?: number
  selection_end?: number
  quote_context?: string
  created_at: string
  resolved: boolean
  resolved_at?: string
  replies: Reply[]
}

interface TextSelection {
  text: string
  pageNumber: number
  startOffset: number
  endOffset: number
  contextBefore: string
  contextAfter: string
  rect?: DOMRect
}

interface DocumentViewerProps {
  url: string
  contentId: string
  sessionId: string
  privacyMode?: string
}

// Normalize text for comparison
function normalizeText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, ' ')
    .trim()
    .toLowerCase()
}

export default function DocumentViewer({ url, contentId, sessionId, privacyMode = 'public' }: DocumentViewerProps) {
  const [numPages, setNumPages] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [scale, setScale] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [comments, setComments] = useState<Comment[]>([])
  const [canComment, setCanComment] = useState(true)
  
  // Inline comment state
  const [selectedText, setSelectedText] = useState<TextSelection | null>(null)
  const [showInlineComment, setShowInlineComment] = useState(false)
  const [inlineCommentPosition, setInlineCommentPosition] = useState({ x: 0, y: 0 })
  const [inlineCommentText, setInlineCommentText] = useState('')
  const [inlineViewerName, setInlineViewerName] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null)
  
  const containerRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const observerRef = useRef<IntersectionObserver | null>(null)
  const inlineCommentRef = useRef<HTMLDivElement>(null)
  
  const maxPageReached = useRef<number>(1)
  const viewedPages = useRef<Set<number>>(new Set([1]))
  const trackedMilestones = useRef<Set<number>>(new Set())
  const lastScrollTime = useRef<number>(0)

  // Reset state when URL changes
  useEffect(() => {
    if (url) {
      setNumPages(0)
      setCurrentPage(1)
      setLoading(true)
      setError('')
      setComments([])
      maxPageReached.current = 1
      viewedPages.current = new Set([1])
      trackedMilestones.current = new Set()
    }
  }, [url])

  // Check if commenting is allowed
  useEffect(() => {
    let mounted = true
    
    const checkCommentPermission = async () => {
      try {
        const response = await api.get(`/comments/content/${contentId}/can-comment`)
        if (mounted) {
          setCanComment(response.data.canComment)
        }
      } catch (error) {
        console.error('Error checking comment permission:', error)
        if (mounted) {
          setCanComment(false)
        }
      }
    }
    
    checkCommentPermission()
    
    return () => {
      mounted = false
    }
  }, [contentId])

  // Fetch comments
  const fetchComments = useCallback(async () => {
    try {
      const response = await api.get(`/comments/content/${contentId}`)
      setComments(response.data)
    } catch (error) {
      console.error('Error fetching comments:', error)
    }
  }, [contentId])

  useEffect(() => {
    let mounted = true
    
    const loadComments = async () => {
      try {
        const response = await api.get(`/comments/content/${contentId}`)
        if (mounted) {
          setComments(response.data)
        }
      } catch (error) {
        console.error('Error fetching comments:', error)
      }
    }
    
    loadComments()
    
    return () => {
      mounted = false
    }
  }, [contentId])

  // ============= NEW HIGHLIGHTING SYSTEM =============
  
  /**
   * Create highlight overlays using absolute positioning based on text span positions
   * This approach works reliably with zoom because we recalculate positions on demand
   */
  const createHighlightOverlays = useCallback((
    textLayer: HTMLElement,
    startOffset: number,
    endOffset: number,
    pageContent: HTMLElement
  ) => {
    try {
      // Get all text spans in the text layer
      const spans = Array.from(textLayer.querySelectorAll('span[role="presentation"]'))
      if (spans.length === 0) {
        console.warn('No text spans found in text layer')
        return
      }

      // Build a map of character positions to spans
      let currentPos = 0
      const spanMap: Array<{ span: HTMLElement; start: number; end: number; text: string }> = []
      
      spans.forEach((span) => {
        const text = span.textContent || ''
        if (text) {
          spanMap.push({
            span: span as HTMLElement,
            start: currentPos,
            end: currentPos + text.length,
            text
          })
          currentPos += text.length
        }
      })

      // Find spans that overlap with our selection range
      const overlappingSpans = spanMap.filter(
        ({ start, end }) => start < endOffset && end > startOffset
      )

      if (overlappingSpans.length === 0) {
        console.warn('No overlapping spans found for range', startOffset, '-', endOffset)
        return
      }

      // Create highlight for each overlapping span
      const pageRect = pageContent.getBoundingClientRect()
      
      overlappingSpans.forEach(({ span, start, end }) => {
        const spanRect = span.getBoundingClientRect()
        
        if (spanRect.width === 0 || spanRect.height === 0) return

        // Calculate what portion of this span to highlight
        const highlightStart = Math.max(0, startOffset - start)
        const highlightEnd = Math.min(end - start, endOffset - start)
        const spanText = span.textContent || ''
        
        // If we need to highlight only part of the span, create a more precise overlay
        let highlightRect = spanRect
        
        if (highlightStart > 0 || highlightEnd < spanText.length) {
          // Create a temporary range to get exact bounds of the highlighted portion
          try {
            const textNode = span.firstChild
            if (textNode && textNode.nodeType === Node.TEXT_NODE) {
              const range = document.createRange()
              range.setStart(textNode, highlightStart)
              range.setEnd(textNode, highlightEnd)
              const rects = range.getClientRects()
              if (rects.length > 0) {
                // Use the first rect (for multi-line, we'll get multiple spans anyway)
                highlightRect = rects[0]
              }
            }
          } catch (e) {
            // Fallback to full span rect
            console.warn('Could not create precise range, using full span')
          }
        }

        // Create overlay div
        const overlay = document.createElement('div')
        overlay.className = 'text-highlight-overlay'
        overlay.style.position = 'absolute'
        overlay.style.left = `${highlightRect.left - pageRect.left}px`
        overlay.style.top = `${highlightRect.top - pageRect.top}px`
        overlay.style.width = `${highlightRect.width}px`
        overlay.style.height = `${highlightRect.height}px`
        overlay.style.pointerEvents = 'none'
        overlay.style.zIndex = '5'
        overlay.dataset.highlightId = highlightedCommentId || 'temp'
        
        pageContent.appendChild(overlay)
      })

      console.log(`Created ${overlappingSpans.length} highlight overlays for range ${startOffset}-${endOffset}`)
    } catch (error) {
      console.error('Error creating highlight overlays:', error)
    }
  }, [highlightedCommentId])

  /**
   * Clear all highlight overlays
   */
  const clearHighlights = useCallback(() => {
    const allHighlights = document.querySelectorAll('.text-highlight-overlay')
    allHighlights.forEach(el => el.remove())
  }, [])

  /**
   * Find text position in page using multiple strategies
   */
  const findTextInPage = useCallback((
    textLayer: HTMLElement,
    searchText: string,
    selectionStart?: number,
    selectionEnd?: number,
    quoteContext?: string
  ): { start: number; end: number } | null => {
    // Get all text from the page
    const spans = Array.from(textLayer.querySelectorAll('span[role="presentation"]'))
    let fullText = ''
    spans.forEach(span => {
      fullText += span.textContent || ''
    })

    // Strategy 1: Use stored offsets if provided and valid
    if (selectionStart !== undefined && selectionEnd !== undefined) {
      const textAtOffset = fullText.substring(selectionStart, selectionEnd)
      if (normalizeText(textAtOffset) === normalizeText(searchText)) {
        return { start: selectionStart, end: selectionEnd }
      }
      // Try with some tolerance
      const tolerance = 10
      for (let offset = -tolerance; offset <= tolerance; offset++) {
        const adjustedStart = selectionStart + offset
        const adjustedEnd = selectionEnd + offset
        if (adjustedStart >= 0 && adjustedEnd <= fullText.length) {
          const textAtAdjusted = fullText.substring(adjustedStart, adjustedEnd)
          if (normalizeText(textAtAdjusted) === normalizeText(searchText)) {
            return { start: adjustedStart, end: adjustedEnd }
          }
        }
      }
    }

    // Strategy 2: Use context to find the right occurrence
    if (quoteContext) {
      const normalizedContext = normalizeText(quoteContext)
      const normalizedFullText = normalizeText(fullText)
      const normalizedSearch = normalizeText(searchText)
      
      let contextPos = normalizedFullText.indexOf(normalizedContext)
      if (contextPos !== -1) {
        // Find search text within context
        const searchInContext = normalizedContext.indexOf(normalizedSearch)
        if (searchInContext !== -1) {
          // Map back to original text positions
          const start = contextPos + searchInContext
          const end = start + searchText.length
          return { start, end }
        }
      }
    }

    // Strategy 3: Simple text search (first occurrence)
    const normalizedSearch = normalizeText(searchText)
    const normalizedFullText = normalizeText(fullText)
    const index = normalizedFullText.indexOf(normalizedSearch)
    
    if (index !== -1) {
      return { start: index, end: index + searchText.length }
    }

    return null
  }, [])

  /**
   * Highlight text for a comment
   */
  const highlightComment = useCallback((comment: Comment) => {
    if (!comment.selected_text || !comment.page_number) return

    const pageElement = pageRefs.current.get(comment.page_number)
    if (!pageElement) return

    const pageContent = pageElement.querySelector('.page-content') as HTMLElement
    if (!pageContent) return

    const textLayer = pageElement.querySelector('.react-pdf__Page__textContent') as HTMLElement
    if (!textLayer) return

    // Find the text position
    const position = findTextInPage(
      textLayer,
      comment.selected_text,
      comment.selection_start,
      comment.selection_end,
      comment.quote_context
    )

    if (position) {
      clearHighlights()
      createHighlightOverlays(textLayer, position.start, position.end, pageContent)
    } else {
      console.warn('Could not find text to highlight:', comment.selected_text.substring(0, 50))
    }
  }, [findTextInPage, createHighlightOverlays, clearHighlights])

  /**
   * Calculate selection offset from browser Selection
   */
  const calculateSelectionOffset = useCallback((pageElement: HTMLElement): {
    start: number
    end: number
    contextBefore: string
    contextAfter: string
  } | null => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null

    const textLayer = pageElement.querySelector('.react-pdf__Page__textContent') as HTMLElement
    if (!textLayer) return null

    // Get all text spans
    const spans = Array.from(textLayer.querySelectorAll('span[role="presentation"]'))
    let fullText = ''
    const spanMap: Array<{ span: HTMLElement; start: number; end: number }> = []
    
    spans.forEach((span) => {
      const text = span.textContent || ''
      spanMap.push({
        span: span as HTMLElement,
        start: fullText.length,
        end: fullText.length + text.length
      })
      fullText += text
    })

    const range = selection.getRangeAt(0)
    
    // Find start and end offsets by walking through spans
    let startOffset = 0
    let endOffset = 0
    let foundStart = false
    let foundEnd = false

    for (const { span, start, end } of spanMap) {
      const textNode = span.firstChild
      if (!textNode || textNode.nodeType !== Node.TEXT_NODE) continue

      // Check if selection starts in this span
      if (!foundStart && span.contains(range.startContainer)) {
        if (range.startContainer === textNode) {
          startOffset = start + range.startOffset
        } else {
          startOffset = start
        }
        foundStart = true
      }

      // Check if selection ends in this span
      if (!foundEnd && span.contains(range.endContainer)) {
        if (range.endContainer === textNode) {
          endOffset = start + range.endOffset
        } else {
          endOffset = end
        }
        foundEnd = true
      }

      if (foundStart && foundEnd) break
    }

    if (!foundStart || !foundEnd) {
      // Fallback: try to find the selected text in the full text
      const selectedText = selection.toString()
      const normalizedSelected = normalizeText(selectedText)
      const normalizedFull = normalizeText(fullText)
      const index = normalizedFull.indexOf(normalizedSelected)
      
      if (index !== -1) {
        startOffset = index
        endOffset = index + selectedText.length
      } else {
        return null
      }
    }

    // Get context
    const contextStart = Math.max(0, startOffset - 50)
    const contextEnd = Math.min(fullText.length, endOffset + 50)
    const contextBefore = fullText.substring(contextStart, startOffset)
    const contextAfter = fullText.substring(endOffset, contextEnd)

    return { start: startOffset, end: endOffset, contextBefore, contextAfter }
  }, [])

  /**
   * Handle text selection by user
   */
  const handleTextSelection = useCallback(() => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return

    const text = selection.toString().trim()
    if (!text || text.length < 3) return

    const range = selection.getRangeAt(0)
    const commonAncestor = range.commonAncestorContainer
    const ancestorElement = commonAncestor instanceof Element ? commonAncestor : commonAncestor.parentElement
    
    if (!ancestorElement || !containerRef.current?.contains(ancestorElement)) return
    if (ancestorElement.closest('.comment-card-inline') || ancestorElement.closest('.inline-comment-box')) return

    // Find which page the selection is in
    let pageElement: HTMLElement | null = ancestorElement as HTMLElement
    while (pageElement && !pageElement.hasAttribute('data-page')) {
      pageElement = pageElement.parentElement as HTMLElement
    }

    if (!pageElement) return

    const pageNum = parseInt(pageElement.getAttribute('data-page') || '1')

    // Calculate offset
    const offsetInfo = calculateSelectionOffset(pageElement)
    if (!offsetInfo) return

    const rect = range.getBoundingClientRect()
    const containerRect = containerRef.current?.getBoundingClientRect()
    
    if (!containerRect || rect.width === 0 || !canComment) return

    const scrollTop = containerRef.current?.scrollTop || 0
    const scrollLeft = containerRef.current?.scrollLeft || 0
    
    setInlineCommentPosition({
      x: rect.right - containerRect.left + scrollLeft + 20,
      y: rect.top - containerRect.top + scrollTop,
    })
    
    setSelectedText({
      text: selection.toString(),
      pageNumber: pageNum,
      startOffset: offsetInfo.start,
      endOffset: offsetInfo.end,
      contextBefore: offsetInfo.contextBefore,
      contextAfter: offsetInfo.contextAfter,
      rect,
    })
    
    setShowInlineComment(true)
    setActiveCommentId(null)
    setHighlightedCommentId(null)
    clearHighlights()
    
    setTimeout(() => {
      const textarea = inlineCommentRef.current?.querySelector('textarea')
      if (textarea) textarea.focus()
    }, 100)
  }, [canComment, calculateSelectionOffset, clearHighlights])

  // Re-highlight when zoom changes
  useEffect(() => {
    if (highlightedCommentId) {
      const comment = comments.find(c => c.id === highlightedCommentId)
      if (comment) {
        const timeout = setTimeout(() => {
          highlightComment(comment)
        }, 300)
        return () => clearTimeout(timeout)
      }
    }
  }, [scale, highlightedCommentId, comments, highlightComment])

  // Listen for text selection events
  useEffect(() => {
    let selectionTimeout: NodeJS.Timeout

    const handleMouseUp = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (target?.closest('.inline-comment-box') || target?.closest('.comment-card-inline')) return
      
      clearTimeout(selectionTimeout)
      selectionTimeout = setTimeout(handleTextSelection, 100)
    }

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (target?.closest('.inline-comment-box') || target?.closest('.comment-card-inline')) return
      
      if (showInlineComment && !selectedText) {
        setShowInlineComment(false)
      }
    }

    document.addEventListener('mouseup', handleMouseUp)
    document.addEventListener('mousedown', handleMouseDown)
    
    return () => {
      clearTimeout(selectionTimeout)
      document.removeEventListener('mouseup', handleMouseUp)
      document.removeEventListener('mousedown', handleMouseDown)
    }
  }, [handleTextSelection, showInlineComment, selectedText])

  // ============= END NEW HIGHLIGHTING SYSTEM =============

  // Track page view
  const trackPageView = useCallback((page: number) => {
    viewedPages.current.add(page)
    maxPageReached.current = Math.max(maxPageReached.current, page)
    
    const progress = numPages > 0 ? Math.round((maxPageReached.current / numPages) * 100) : 0
    
    analyticsService.trackDocEvent(sessionId, {
      event_type: 'doc_page_viewed',
      page_number: page,
      scroll_depth: progress,
    })

    if (numPages > 0) {
      const milestones = [25, 50, 75, 90, 100]
      for (const milestone of milestones) {
        if (progress >= milestone && !trackedMilestones.current.has(milestone)) {
          trackedMilestones.current.add(milestone)
          analyticsService.trackDocEvent(sessionId, {
            event_type: 'doc_milestone',
            page_number: page,
            scroll_depth: progress,
            milestone,
          })
        }
      }
    }
  }, [sessionId, numPages])

  // Setup intersection observer
  useEffect(() => {
    if (numPages === 0) return

    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const pageNum = parseInt(entry.target.getAttribute('data-page') || '1')
            setCurrentPage(pageNum)
            
            const now = Date.now()
            if (now - lastScrollTime.current > 1000) {
              trackPageView(pageNum)
              lastScrollTime.current = now
            }
          }
        })
      },
      {
        root: containerRef.current,
        rootMargin: '-40% 0px -40% 0px',
        threshold: 0,
      }
    )

    return () => {
      observerRef.current?.disconnect()
    }
  }, [numPages, trackPageView])

  const setPageRef = useCallback((pageNum: number, element: HTMLDivElement | null) => {
    if (element) {
      pageRefs.current.set(pageNum, element)
      observerRef.current?.observe(element)
    }
  }, [])

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect()
    }
  }, [])

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    console.log('[DocumentViewer] PDF loaded successfully, pages:', numPages)
    setNumPages(numPages)
    setLoading(false)
    setError('')
  }

  const onDocumentLoadError = (error: Error) => {
    console.error('[DocumentViewer] Error loading PDF:', error)
    console.error('[DocumentViewer] PDF URL:', url)
    
    let errorMessage = 'Failed to load document'
    if (error.message.includes('CORS') || error.message.includes('NetworkError')) {
      errorMessage = 'Failed to load document: CORS or network error. Please check the file URL.'
    } else if (error.message.includes('Invalid PDF')) {
      errorMessage = 'Failed to load document: Invalid PDF file format.'
    } else {
      errorMessage = `Failed to load document: ${error.message}`
    }
    
    setError(errorMessage)
    setLoading(false)
  }

  const goToPage = (page: number) => {
    const pageElement = pageRefs.current.get(page)
    if (pageElement && containerRef.current) {
      pageElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleZoomIn = () => {
    setScale(prev => Math.min(prev + 0.25, 3))
  }

  const handleZoomOut = () => {
    setScale(prev => Math.max(prev - 0.25, 0.5))
  }

  const handleResetZoom = () => {
    setScale(1)
  }

  const handleSubmitComment = async () => {
    if (!inlineCommentText.trim() || !selectedText) return

    setSubmittingComment(true)
    try {
      await api.post('/comments', {
        content_id: contentId,
        session_id: sessionId,
        viewer_name: inlineViewerName.trim() || undefined,
        page_number: selectedText.pageNumber,
        text: inlineCommentText.trim(),
        selected_text: selectedText.text,
        selection_start: selectedText.startOffset,
        selection_end: selectedText.endOffset,
        quote_context: selectedText.contextBefore + selectedText.text + selectedText.contextAfter,
      })

      await fetchComments()
      
      setInlineCommentText('')
      setInlineViewerName('')
      setShowInlineComment(false)
      setSelectedText(null)
      
      window.getSelection()?.removeAllRanges()
    } catch (error) {
      console.error('Error submitting comment:', error)
      alert('Failed to submit comment')
    } finally {
      setSubmittingComment(false)
    }
  }

  const handleCancelComment = () => {
    setShowInlineComment(false)
    setSelectedText(null)
    setInlineCommentText('')
    setInlineViewerName('')
    window.getSelection()?.removeAllRanges()
  }

  const toggleComment = (comment: Comment) => {
    const isExpanding = activeCommentId !== comment.id
    const newActiveId = isExpanding ? comment.id : null
    setActiveCommentId(newActiveId)
    setReplyingTo(null)
    
    if (isExpanding && comment.selected_text) {
      setHighlightedCommentId(comment.id)
      
      if (comment.page_number) {
        goToPage(comment.page_number)
        setTimeout(() => {
          highlightComment(comment)
        }, 800)
      }
    } else {
      setHighlightedCommentId(null)
      clearHighlights()
    }
  }

  const handleReply = async (commentId: string) => {
    if (!replyText.trim()) return

    try {
      await api.post('/comments', {
        content_id: contentId,
        parent_id: commentId,
        text: replyText.trim(),
        viewer_name: inlineViewerName.trim() || undefined,
        page_number: comments.find(c => c.id === commentId)?.page_number,
        session_id: sessionId || undefined,
      })

      await fetchComments()
      setReplyText('')
      setReplyingTo(null)
    } catch (error) {
      console.error('Error submitting reply:', error)
      alert('Failed to submit reply')
    }
  }

  const handleResolveComment = async (commentId: string, resolved: boolean) => {
    try {
      await api.patch(`/comments/${commentId}/resolve`, {
        resolved: resolved,
      })

      await fetchComments()
    } catch (error) {
      console.error('Error updating comment status:', error)
      alert('Failed to update comment status')
    }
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

  const pageComments = comments.filter(c => c.page_number === currentPage)

  // Memoize document file options to prevent re-renders
  const documentFile = useMemo(() => {
    if (!url) return null
    return {
      url: url,
      httpHeaders: {
        'Accept': 'application/pdf',
      },
      withCredentials: false,
    }
  }, [url])

  const documentOptions = useMemo(() => ({
    cMapUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/standard_fonts/`,
  }), [])

  if (!url) {
    return (
      <div className="doc-error">
        <div className="error-icon">⚠️</div>
        <p>No document URL provided</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="doc-error">
        <div className="error-icon">⚠️</div>
        <p>{error}</p>
        <button 
          onClick={() => {
            setError('')
            setLoading(true)
            setNumPages(0)
          }}
          style={{ marginTop: '16px', padding: '8px 16px', cursor: 'pointer' }}
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="doc-viewer">
      {/* Header */}
      <div className="doc-header">
        <div className="doc-controls">
          <button 
            className="zoom-btn zoom-out-btn" 
            onClick={handleZoomOut} 
            disabled={scale <= 0.5}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              <line x1="8" y1="11" x2="14" y2="11"></line>
            </svg>
          </button>
          <span className="zoom-level">{Math.round(scale * 100)}%</span>
          <button 
            className="zoom-btn zoom-in-btn" 
            onClick={handleZoomIn} 
            disabled={scale >= 3}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              <line x1="11" y1="8" x2="11" y2="14"></line>
              <line x1="8" y1="11" x2="14" y2="11"></line>
            </svg>
          </button>
          <button 
            className="zoom-btn zoom-reset-btn" 
            onClick={handleResetZoom}
            title="Reset zoom"
            aria-label="Reset zoom"
          >
            Reset
          </button>
          <ThemeToggle />
        </div>
        
        <div className="page-indicator">
          {numPages > 0 ? `Page ${currentPage} of ${numPages}` : 'Loading...'}
        </div>
      </div>

      {/* Document Container */}
      <div className="doc-scroll-container" ref={containerRef}>
        {!documentFile ? (
          <div className="document-skeleton-container">
            {[...Array(3)].map((_, index) => (
              <div key={index} className="document-page-skeleton">
                <div className="skeleton-page-header"></div>
                <div className="skeleton-page-content">
                  <div className="skeleton-shimmer"></div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Document
              key={url}
              file={documentFile}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              loading={
                <div className="document-skeleton-container">
                  {[...Array(3)].map((_, index) => (
                    <div key={index} className="document-page-skeleton">
                      <div className="skeleton-page-header"></div>
                      <div className="skeleton-page-content">
                        <div className="skeleton-shimmer"></div>
                      </div>
                    </div>
                  ))}
                </div>
              }
              options={documentOptions}
            >
            {Array.from(new Array(numPages), (_, index) => {
            const pageNum = index + 1
            const commentsOnPage = comments.filter(c => c.page_number === pageNum)

            return (
              <div
                key={`page_${pageNum}`}
                className="page-container"
                data-page={pageNum}
                ref={(el) => setPageRef(pageNum, el)}
              >
                <div className="page-content">
                  <div className="page-number-label">Page {pageNum}</div>
                  <Page
                    pageNumber={pageNum}
                    scale={scale}
                    className="pdf-page"
                    renderTextLayer={true}
                    renderAnnotationLayer={false}
                  />
                </div>

                {/* Comments Rail */}
                <div className="comments-rail">
                  {commentsOnPage.map((comment, idx) => (
                    <div
                      key={comment.id}
                      className={`comment-card-inline ${activeCommentId === comment.id ? 'expanded' : ''} ${comment.resolved ? 'resolved' : ''} ${highlightedCommentId === comment.id ? 'highlighting' : ''}`}
                      style={{ marginTop: idx === 0 ? 0 : 8 }}
                    >
                      <div 
                        className="comment-marker-row"
                        onClick={() => toggleComment(comment)}
                      >
                        <span className="comment-marker">💬</span>
                        <span className="comment-preview">{comment.display_name}</span>
                        {comment.resolved && <span className="resolved-badge" title="Resolved">✓</span>}
                      </div>

                      {activeCommentId === comment.id && (
                        <div className="comment-expanded-content">
                          <div className="comment-header">
                            <div className="comment-author-info">
                              <span className="comment-icon">💬</span>
                              <strong className="comment-author-name">{comment.display_name}</strong>
                            </div>
                            <span className="comment-time">{formatTime(comment.created_at)}</span>
                          </div>
                          
                          {comment.selected_text && (
                            <div className="comment-quote">
                              <span className="quote-pin">📌</span>
                              <span className="quote-text">
                                "{comment.selected_text.substring(0, 100)}{comment.selected_text.length > 100 ? '...' : ''}"
                              </span>
                            </div>
                          )}
                          
                          <div className="comment-text">{comment.text}</div>

                          {/* Replies */}
                          {comment.replies && comment.replies.length > 0 && (
                            <div className="replies-section">
                              {comment.replies.map((reply) => (
                                <div key={reply.id} className="reply-item">
                                  <div className="reply-header">
                                    <strong className="reply-author">{reply.display_name}</strong>
                                    <span className="reply-time">{formatTime(reply.created_at)}</span>
                                  </div>
                                  <div className="reply-text">{reply.text}</div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Reply Input */}
                          {replyingTo === comment.id ? (
                            <div className="reply-input-section">
                              <textarea
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write a reply..."
                                rows={2}
                                className="reply-textarea"
                              />
                              <div className="reply-actions">
                                <button className="cancel-btn" onClick={() => setReplyingTo(null)}>Cancel</button>
                                <button className="submit-btn" onClick={() => handleReply(comment.id)} disabled={!replyText.trim()}>
                                  Reply
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="comment-actions">
                              <button 
                                className="action-btn reply-btn" 
                                onClick={() => setReplyingTo(comment.id)}
                              >
                                Reply
                              </button>
                              {!comment.resolved ? (
                                <button 
                                  className="action-btn resolve-btn" 
                                  onClick={() => handleResolveComment(comment.id, true)}
                                >
                                  Resolve
                                </button>
                              ) : (
                                <button 
                                  className="action-btn reopen-btn" 
                                  onClick={() => handleResolveComment(comment.id, false)}
                                >
                                  Re-open
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
          </Document>
        )}

        {/* Inline Comment Box */}
        {showInlineComment && selectedText && (
          <div
            ref={inlineCommentRef}
            className="inline-comment-box"
            style={{
              position: 'absolute',
              left: `${inlineCommentPosition.x}px`,
              top: `${inlineCommentPosition.y}px`,
            }}
          >
            <div className="inline-comment-header">
              <div className="inline-comment-title">
                <span className="comment-icon-header">💬</span>
                <span className="comment-title-text">Add Comment</span>
              </div>
              <button className="close-btn" onClick={handleCancelComment} aria-label="Close">
                <span className="close-icon">✕</span>
              </button>
            </div>
            <div className="selected-text-preview">
              "{selectedText.text.substring(0, 100)}{selectedText.text.length > 100 ? '...' : ''}"
            </div>
            <div className="inline-comment-form">
              <input
                type="text"
                className="name-input"
                placeholder="Your name (optional)"
                value={inlineViewerName}
                onChange={(e) => setInlineViewerName(e.target.value)}
              />
              <div className="comment-textarea-wrapper">
                <textarea
                  className="comment-input"
                  placeholder="Write your comment..."
                  value={inlineCommentText}
                  onChange={(e) => setInlineCommentText(e.target.value)}
                  rows={4}
                />
              </div>
              <div className="inline-comment-actions">
                <button className="cancel-btn" onClick={handleCancelComment}>Cancel</button>
                <button
                  className="submit-btn"
                  onClick={handleSubmitComment}
                  disabled={!inlineCommentText.trim() || submittingComment}
                >
                  {submittingComment ? 'Submitting...' : 'Comment'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="doc-footer">
        <div className="page-dots">
          {Array.from(new Array(Math.min(numPages, 10)), (_, index) => {
            const pageNum = index + 1
            const hasComments = comments.some(c => c.page_number === pageNum)
            return (
              <button
                key={pageNum}
                className={`page-dot ${currentPage === pageNum ? 'active' : ''} ${hasComments ? 'has-comments' : ''}`}
                onClick={() => goToPage(pageNum)}
                title={`Page ${pageNum}`}
              >
                {pageNum}
              </button>
            )
          })}
          {numPages > 10 && <span className="more-pages">+{numPages - 10} more</span>}
        </div>
      </div>
    </div>
  )
}
