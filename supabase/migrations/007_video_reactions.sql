-- Migration: Add reactions table for videos and documents
-- This allows viewers to react to content with emojis

-- Create reactions table
CREATE TABLE IF NOT EXISTS reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  session_id UUID REFERENCES viewer_sessions(id) ON DELETE SET NULL,
  viewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  anonymous_id TEXT,
  viewer_name TEXT,
  reaction_type TEXT NOT NULL, -- 'like', 'love', 'fire', 'clap', 'think', 'wow'
  timestamp_seconds INTEGER, -- For video: the timestamp where reaction was added
  created_at TIMESTAMPTZ DEFAULT NOW(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE
);

-- Add timestamp_seconds column to comments table for video comments
ALTER TABLE comments ADD COLUMN IF NOT EXISTS timestamp_seconds INTEGER;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_reactions_content_id ON reactions(content_id);
CREATE INDEX IF NOT EXISTS idx_reactions_tenant_id ON reactions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_comments_timestamp ON comments(timestamp_seconds) WHERE timestamp_seconds IS NOT NULL;

-- Enable RLS
ALTER TABLE reactions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for reactions
CREATE POLICY "reactions_tenant_isolation" ON reactions
  USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY "reactions_insert_public" ON reactions
  FOR INSERT WITH CHECK (true);

CREATE POLICY "reactions_select_public" ON reactions
  FOR SELECT USING (true);
