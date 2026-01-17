-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Content table
CREATE TABLE content (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type VARCHAR(20) NOT NULL CHECK (type IN ('video', 'document')),
  title VARCHAR(255) NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  privacy_mode VARCHAR(20) NOT NULL DEFAULT 'unlisted' CHECK (privacy_mode IN ('public', 'unlisted', 'password')),
  password_hash VARCHAR(255),
  slug VARCHAR(255) UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT password_required_for_protected CHECK (
    (privacy_mode = 'password' AND password_hash IS NOT NULL) OR
    (privacy_mode != 'password')
  )
);

-- Assets table
CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  duration INTEGER, -- in seconds for videos
  pages INTEGER, -- for documents
  thumbnail TEXT,
  size BIGINT NOT NULL, -- in bytes
  mime_type VARCHAR(100) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Viewer sessions table
CREATE TABLE viewer_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  viewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  anonymous_id VARCHAR(255), -- cookie-based ID for anonymous viewers
  ip_hash VARCHAR(64), -- hashed IP address
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ended_at TIMESTAMP WITH TIME ZONE,
  max_progress_percent DECIMAL(5,2) DEFAULT 0,
  total_watch_seconds INTEGER DEFAULT 0,
  last_playhead_seconds INTEGER DEFAULT 0
);

-- Video events table
CREATE TABLE video_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES viewer_sessions(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  playhead_seconds INTEGER NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Document events table
CREATE TABLE doc_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES viewer_sessions(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  page_number INTEGER,
  scroll_depth DECIMAL(5,2),
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Notifications table
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  viewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  viewer_name VARCHAR(255),
  anonymous_id VARCHAR(255),
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  email_sent BOOLEAN DEFAULT FALSE,
  in_app_read BOOLEAN DEFAULT FALSE
);

-- Engagement aggregates table (for caching analytics)
CREATE TABLE engagement_aggregates (
  content_id UUID PRIMARY KEY REFERENCES content(id) ON DELETE CASCADE,
  unique_viewers INTEGER DEFAULT 0,
  total_plays INTEGER DEFAULT 0,
  avg_watch_time INTEGER DEFAULT 0, -- in seconds
  completion_rate DECIMAL(5,2) DEFAULT 0,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_content_owner ON content(owner_id);
CREATE INDEX idx_content_slug ON content(slug);
CREATE INDEX idx_assets_content ON assets(content_id);
CREATE INDEX idx_sessions_content ON viewer_sessions(content_id);
CREATE INDEX idx_sessions_viewer ON viewer_sessions(viewer_id);
CREATE INDEX idx_sessions_anonymous ON viewer_sessions(anonymous_id);
CREATE INDEX idx_video_events_session ON video_events(session_id);
CREATE INDEX idx_doc_events_session ON doc_events(session_id);
CREATE INDEX idx_notifications_owner ON notifications(owner_id);
CREATE INDEX idx_notifications_content ON notifications(content_id);
CREATE INDEX idx_notifications_status ON notifications(status);

-- Function to update engagement aggregates
CREATE OR REPLACE FUNCTION update_engagement_aggregates(p_content_id UUID)
RETURNS void AS $$
BEGIN
  INSERT INTO engagement_aggregates (content_id, unique_viewers, total_plays, avg_watch_time, completion_rate, last_updated)
  SELECT 
    p_content_id,
    COUNT(DISTINCT COALESCE(viewer_id::text, anonymous_id)) as unique_viewers,
    COUNT(*) as total_plays,
    COALESCE(AVG(total_watch_seconds), 0)::INTEGER as avg_watch_time,
    COALESCE(
      (COUNT(*) FILTER (WHERE max_progress_percent >= 90)::DECIMAL / NULLIF(COUNT(*), 0) * 100),
      0
    ) as completion_rate,
    NOW()
  FROM viewer_sessions
  WHERE content_id = p_content_id
  ON CONFLICT (content_id) DO UPDATE SET
    unique_viewers = EXCLUDED.unique_viewers,
    total_plays = EXCLUDED.total_plays,
    avg_watch_time = EXCLUDED.avg_watch_time,
    completion_rate = EXCLUDED.completion_rate,
    last_updated = NOW();
END;
$$ LANGUAGE plpgsql;

-- Trigger to update aggregates when sessions are updated
CREATE OR REPLACE FUNCTION trigger_update_engagement()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM update_engagement_aggregates(NEW.content_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_engagement_on_session_update
AFTER INSERT OR UPDATE ON viewer_sessions
FOR EACH ROW
EXECUTE FUNCTION trigger_update_engagement();
