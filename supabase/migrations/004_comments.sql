-- Comments table for documents
CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  session_id UUID REFERENCES viewer_sessions(id) ON DELETE SET NULL,
  viewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  anonymous_id VARCHAR(255),
  viewer_name VARCHAR(255),
  page_number INTEGER,
  text TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_comments_content ON comments(content_id);
CREATE INDEX IF NOT EXISTS idx_comments_page ON comments(content_id, page_number);
CREATE INDEX IF NOT EXISTS idx_comments_session ON comments(session_id);

-- Add tenant_id for multi-tenancy
ALTER TABLE comments ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);

-- Enable RLS
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

-- RLS policies for comments
CREATE POLICY comments_select_policy ON comments
  FOR SELECT USING (
    -- Content owner can see all comments
    EXISTS (
      SELECT 1 FROM content c 
      WHERE c.id = comments.content_id 
      AND c.owner_id = current_setting('app.current_user_id', true)::uuid
    )
    OR
    -- Viewer can see comments on content they're viewing
    content_id IN (SELECT content_id FROM viewer_sessions WHERE id = comments.session_id)
  );

CREATE POLICY comments_insert_policy ON comments
  FOR INSERT WITH CHECK (true);

CREATE POLICY comments_update_policy ON comments
  FOR UPDATE USING (
    viewer_id = current_setting('app.current_user_id', true)::uuid
    OR anonymous_id = current_setting('app.anonymous_id', true)
  );

CREATE POLICY comments_delete_policy ON comments
  FOR DELETE USING (
    viewer_id = current_setting('app.current_user_id', true)::uuid
    OR EXISTS (
      SELECT 1 FROM content c 
      WHERE c.id = comments.content_id 
      AND c.owner_id = current_setting('app.current_user_id', true)::uuid
    )
  );
