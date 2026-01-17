import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../services/api'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area } from 'recharts'
import './ContentAnalytics.css'

interface ContentInfo {
  id: string
  type: 'video' | 'document'
  title: string
  pages?: number
  duration?: number
}

interface UniqueUser {
  viewer_id?: string
  anonymous_id?: string
  email?: string
  visit_count: number
  last_visit: string
  first_visit: string
  total_time_spent: number
  max_progress: number
  is_authenticated: boolean
}

interface AnalyticsData {
  content: ContentInfo
  aggregates: {
    unique_viewers: number
    total_plays: number
    avg_watch_time: number
    completion_rate: number | null | string
  }
  uniqueVisitors: {
    authenticated: number
    anonymous: number
    total: number
  }
  uniqueUsers: UniqueUser[]
  sessions: Array<{
    id: string
    viewer_id?: string
    anonymous_id?: string
    viewer_email?: string
    started_at: string
    max_progress_percent: number | string | null
    total_watch_seconds: number | string | null
    last_playhead_seconds?: number | string | null
  }>
  videoEvents: Array<{
    timestamp: string
    event_type: string
    playhead_seconds: number
  }>
  docEvents: Array<{
    timestamp: string
    event_type: string
    page_number: number
    scroll_depth?: number
  }>
}

const COLORS = ['#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899']

export default function ContentAnalytics() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (id) {
      fetchAnalytics()
    }
  }, [id])

  const fetchAnalytics = async () => {
    try {
      const response = await api.get(`/analytics/content/${id}`)
      setAnalytics(response.data)
    } catch (err: any) {
      console.error('Failed to fetch analytics:', err)
      setError(err.response?.data?.error || 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }

  // Helper to safely parse numbers from database
  const safeNumber = (value: number | string | null | undefined): number => {
    if (value == null) return 0
    const num = typeof value === 'number' ? value : parseFloat(String(value))
    return isNaN(num) ? 0 : num
  }

  const formatTime = (seconds: number | null | undefined): string => {
    if (seconds == null || isNaN(Number(seconds))) {
      return '0m 0s'
    }
    const secs = Math.round(Number(seconds))
    const mins = Math.floor(secs / 60)
    const remainingSecs = secs % 60
    return `${mins}m ${remainingSecs}s`
  }

  if (loading) {
    return (
      <div className="analytics-loading">
        <div className="spinner"></div>
        <p>Loading analytics...</p>
      </div>
    )
  }

  if (error || !analytics) {
    return (
      <div className="analytics-error">
        <span className="error-icon">📊</span>
        <h2>Unable to Load Analytics</h2>
        <p>{error || 'Failed to load analytics data'}</p>
        <button onClick={() => navigate('/dashboard')} className="btn btn-primary">
          Back to Dashboard
        </button>
      </div>
    )
  }

  const isDocument = analytics.content.type === 'document'
  const isVideo = analytics.content.type === 'video'

  // Prepare timeline data (views over time)
  const timelineData = analytics.sessions.reduce((acc: any[], session) => {
    const date = new Date(session.started_at).toLocaleDateString()
    const existing = acc.find((item) => item.date === date)
    if (existing) {
      existing.views += 1
    } else {
      acc.push({ date, views: 1 })
    }
    return acc
  }, [])

  // Video-specific: Watch time distribution
  const getVideoWatchTimeDistribution = () => {
    const distribution = [
      { name: '0-25%', value: 0 },
      { name: '25-50%', value: 0 },
      { name: '50-75%', value: 0 },
      { name: '75-100%', value: 0 },
    ]
    
    analytics.sessions.forEach(session => {
      const progress = safeNumber(session.max_progress_percent)
      if (progress <= 25) distribution[0].value++
      else if (progress <= 50) distribution[1].value++
      else if (progress <= 75) distribution[2].value++
      else distribution[3].value++
    })
    
    return distribution.filter(d => d.value > 0)
  }

  // Video-specific: Playback timeline
  const getPlaybackTimeline = () => {
    if (!analytics.videoEvents.length) return []
    
    const events = analytics.videoEvents.reduce((acc: any, event) => {
      const second = Math.floor(event.playhead_seconds / 10) * 10 // Group by 10 seconds
      if (!acc[second]) {
        acc[second] = { time: second, plays: 0 }
      }
      acc[second].plays++
      return acc
    }, {})
    
    return Object.values(events).sort((a: any, b: any) => a.time - b.time)
  }

  // Document-specific: Page views distribution
  const getPageViewsDistribution = () => {
    if (!analytics.docEvents.length) return []
    
    const pageViews: Record<number, number> = {}
    analytics.docEvents.forEach(event => {
      if (event.page_number) {
        pageViews[event.page_number] = (pageViews[event.page_number] || 0) + 1
      }
    })
    
    return Object.entries(pageViews)
      .map(([page, views]) => ({ page: `Page ${page}`, views }))
      .sort((a, b) => parseInt(a.page.split(' ')[1]) - parseInt(b.page.split(' ')[1]))
  }

  // Document-specific: Reading progress
  const getReadingProgress = () => {
    return analytics.sessions.map(session => ({
      viewer: (session.viewer_id || session.anonymous_id || 'Anonymous').substring(0, 8) + '...',
      pagesRead: safeNumber(session.last_playhead_seconds),
      totalPages: analytics.content.pages || 1,
      progress: analytics.content.pages 
        ? Math.min(100, (safeNumber(session.last_playhead_seconds) / analytics.content.pages) * 100)
        : safeNumber(session.max_progress_percent),
    }))
  }

  // Document-specific: Scroll depth analysis
  const getScrollDepthData = () => {
    const depths: Record<string, number> = {
      'Shallow (0-25%)': 0,
      'Medium (25-50%)': 0,
      'Deep (50-75%)': 0,
      'Complete (75-100%)': 0,
    }
    
    analytics.docEvents.forEach(event => {
      const depth = safeNumber(event.scroll_depth)
      if (depth <= 25) depths['Shallow (0-25%)']++
      else if (depth <= 50) depths['Medium (25-50%)']++
      else if (depth <= 75) depths['Deep (50-75%)']++
      else depths['Complete (75-100%)']++
    })
    
    return Object.entries(depths)
      .filter(([_, value]) => value > 0)
      .map(([name, value]) => ({ name, value }))
  }

  return (
    <div className="analytics-page">
      <header className="analytics-header">
        <button onClick={() => navigate('/dashboard')} className="back-button">
          ← Back to Dashboard
        </button>
        <div className="header-title">
          <h1>{analytics.content.title}</h1>
          <span className={`content-badge ${analytics.content.type}`}>
            {isDocument ? '📄' : '🎬'} {analytics.content.type}
          </span>
        </div>
      </header>

      <div className="analytics-content">
        {/* Summary Cards */}
        <div className="analytics-summary">
          <div className="summary-card">
            <h3>Total Unique Visitors</h3>
            <p className="summary-value">{analytics.uniqueVisitors?.total || safeNumber(analytics.aggregates.unique_viewers)}</p>
            {analytics.uniqueVisitors && (
              <div className="summary-breakdown">
                <span className="breakdown-item authenticated">
                  👤 {analytics.uniqueVisitors.authenticated} users
                </span>
                <span className="breakdown-item anonymous">
                  👻 {analytics.uniqueVisitors.anonymous} anonymous
                </span>
              </div>
            )}
          </div>
          <div className="summary-card">
            <h3>{isDocument ? 'Total Opens' : 'Total Plays'}</h3>
            <p className="summary-value">{safeNumber(analytics.aggregates.total_plays)}</p>
          </div>
          <div className="summary-card">
            <h3>{isDocument ? 'Avg Time on Doc' : 'Avg Watch Time'}</h3>
            <p className="summary-value">
              {formatTime(safeNumber(analytics.aggregates.avg_watch_time))}
            </p>
          </div>
          <div className="summary-card">
            <h3>{isDocument ? 'Avg Pages Read' : 'Completion Rate'}</h3>
            <p className="summary-value">
              {isDocument && analytics.content.pages
                ? `${Math.round(safeNumber(analytics.aggregates.completion_rate) / 100 * analytics.content.pages)} / ${analytics.content.pages}`
                : `${safeNumber(analytics.aggregates.completion_rate).toFixed(1)}%`
              }
            </p>
          </div>
        </div>

        {/* Charts Section */}
        <div className="analytics-charts">
          {/* Visitor Type Distribution */}
          {analytics.uniqueVisitors && (
            <div className="chart-card">
              <h3>👥 Visitor Type Distribution</h3>
              {analytics.uniqueVisitors.total > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Authenticated Users', value: analytics.uniqueVisitors.authenticated },
                        { name: 'Anonymous Visitors', value: analytics.uniqueVisitors.anonymous },
                      ].filter(item => item.value > 0)}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent, value }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {[
                        { name: 'Authenticated Users', value: analytics.uniqueVisitors.authenticated },
                        { name: 'Anonymous Visitors', value: analytics.uniqueVisitors.anonymous },
                      ].filter(item => item.value > 0).map((_, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? '#6366f1' : '#8b5cf6'} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="no-data">No visitors yet</div>
              )}
            </div>
          )}

          {/* Views Over Time - Common */}
          <div className="chart-card">
            <h3>📈 {isDocument ? 'Opens' : 'Views'} Over Time</h3>
            {timelineData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={timelineData}>
                  <defs>
                    <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.1}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="date" stroke="#6b7280" fontSize={12} />
                  <YAxis stroke="#6b7280" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px' }}
                  />
                  <Area type="monotone" dataKey="views" stroke="#6366f1" fillOpacity={1} fill="url(#colorViews)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data">No viewing data yet</div>
            )}
          </div>

          {/* Video-specific charts */}
          {isVideo && (
            <>
              <div className="chart-card">
                <h3>🎯 Watch Completion Distribution</h3>
                {analytics.sessions.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={getVideoWatchTimeDistribution()}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {getVideoWatchTimeDistribution().map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="no-data">No viewing data yet</div>
                )}
              </div>

              <div className="chart-card full-width">
                <h3>⏱️ Playback Timeline (Views by Position)</h3>
                {getPlaybackTimeline().length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={getPlaybackTimeline()}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="time" stroke="#6b7280" fontSize={12} tickFormatter={(v) => `${v}s`} />
                      <YAxis stroke="#6b7280" fontSize={12} />
                      <Tooltip 
                        formatter={(value) => [value, 'Views']}
                        labelFormatter={(label) => `At ${label} seconds`}
                      />
                      <Bar dataKey="plays" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="no-data">No playback data yet</div>
                )}
              </div>
            </>
          )}

          {/* Document-specific charts */}
          {isDocument && (
            <>
              <div className="chart-card">
                <h3>📖 Page Views Distribution</h3>
                {getPageViewsDistribution().length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={getPageViewsDistribution()}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="page" stroke="#6b7280" fontSize={12} />
                      <YAxis stroke="#6b7280" fontSize={12} />
                      <Tooltip />
                      <Bar dataKey="views" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="no-data">No page view data yet</div>
                )}
              </div>

              <div className="chart-card">
                <h3>📊 Scroll Depth Analysis</h3>
                {getScrollDepthData().length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={getScrollDepthData()}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name.split(' ')[0]} (${(percent * 100).toFixed(0)}%)`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {getScrollDepthData().map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="no-data">No scroll data yet</div>
                )}
              </div>

              <div className="chart-card full-width">
                <h3>👥 Reader Progress</h3>
                {getReadingProgress().length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={getReadingProgress()} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis type="number" domain={[0, 100]} stroke="#6b7280" fontSize={12} tickFormatter={(v) => `${v}%`} />
                      <YAxis type="category" dataKey="viewer" stroke="#6b7280" fontSize={12} width={80} />
                      <Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Progress']} />
                      <Bar dataKey="progress" fill="#6366f1" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="no-data">No reader data yet</div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Unique Users Table */}
        {analytics.uniqueUsers && analytics.uniqueUsers.length > 0 && (
          <div className="viewer-list">
            <h3>👥 Unique Visitors</h3>
            <table>
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th>Type</th>
                  <th>Visits</th>
                  <th>Total Time</th>
                  <th>Max Progress</th>
                  <th>First Visit</th>
                  <th>Last Visit</th>
                </tr>
              </thead>
              <tbody>
                {analytics.uniqueUsers.map((user, index) => (
                  <tr key={user.viewer_id || user.anonymous_id || index}>
                    <td>
                      <span className="viewer-id">
                        {user.email || 
                         (user.viewer_id ? `User ${user.viewer_id.substring(0, 8)}...` : '') ||
                         (user.anonymous_id ? `Anon ${user.anonymous_id.substring(0, 8)}...` : 'Anonymous')}
                      </span>
                    </td>
                    <td>
                      {user.is_authenticated ? (
                        <span className="viewer-badge authenticated">👤 User</span>
                      ) : (
                        <span className="viewer-badge anonymous">👻 Anonymous</span>
                      )}
                    </td>
                    <td>
                      <strong>{user.visit_count}</strong>
                      {user.visit_count > 1 && <span className="returning-badge">↻ Returning</span>}
                    </td>
                    <td>{formatTime(user.total_time_spent)}</td>
                    <td>
                      <div className="progress-bar-mini">
                        <div 
                          className="progress-fill-mini" 
                          style={{ width: `${Math.min(100, safeNumber(user.max_progress))}%` }}
                        />
                      </div>
                      <span className="progress-text">{safeNumber(user.max_progress).toFixed(1)}%</span>
                    </td>
                    <td>{new Date(user.first_visit).toLocaleDateString()}</td>
                    <td>{new Date(user.last_visit).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Viewer Details Table */}
        <div className="viewer-list">
          <h3>📊 All Viewing Sessions</h3>
          {analytics.sessions.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th>Viewer</th>
                  {isDocument ? (
                    <>
                      <th>Pages Viewed</th>
                      <th>Time on Doc</th>
                    </>
                  ) : (
                    <>
                      <th>Watch Progress</th>
                      <th>Watch Time</th>
                    </>
                  )}
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {analytics.sessions.map((session) => (
                  <tr key={session.id}>
                    <td>
                      <span className="viewer-id">
                        {session.viewer_email 
                          ? session.viewer_email
                          : session.viewer_id 
                            ? `User ${session.viewer_id.substring(0, 8)}...` 
                            : session.anonymous_id 
                              ? `Anon ${session.anonymous_id.substring(0, 8)}...`
                              : 'Anonymous'}
                      </span>
                      {session.viewer_email && (
                        <span className="viewer-badge authenticated">👤 User</span>
                      )}
                      {!session.viewer_email && session.anonymous_id && (
                        <span className="viewer-badge anonymous">👻 Anonymous</span>
                      )}
                    </td>
                    {isDocument ? (
                      <>
                        <td>
                          {safeNumber(session.last_playhead_seconds)} 
                          {analytics.content.pages && ` / ${analytics.content.pages}`}
                        </td>
                        <td>{formatTime(safeNumber(session.total_watch_seconds))}</td>
                      </>
                    ) : (
                      <>
                        <td>
                          <div className="progress-bar-mini">
                            <div 
                              className="progress-fill-mini" 
                              style={{ width: `${Math.min(100, safeNumber(session.max_progress_percent))}%` }}
                            />
                          </div>
                          <span className="progress-text">{safeNumber(session.max_progress_percent).toFixed(1)}%</span>
                        </td>
                        <td>{formatTime(safeNumber(session.total_watch_seconds))}</td>
                      </>
                    )}
                    <td>{new Date(session.started_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="no-data">No viewers yet</div>
          )}
        </div>
      </div>
    </div>
  )
}
