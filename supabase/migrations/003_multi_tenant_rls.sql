-- Multi-tenant and RLS Migration
-- This migration adds tenant support and Row Level Security

-- Create tenants/organizations table
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);

-- Add tenant_id to auth.users
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_auth_users_tenant ON auth.users(tenant_id);

-- Add tenant_id to content table
ALTER TABLE content ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_content_tenant ON content(tenant_id);

-- Add tenant_id to viewer_sessions (derived from content)
-- This will be populated via triggers or application logic

-- Enable Row Level Security on all tables
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE content ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE viewer_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE doc_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement_aggregates ENABLE ROW LEVEL SECURITY;

-- Create function to get current tenant_id from JWT or session
-- For local dev, we'll use a session variable
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS UUID AS $$
BEGIN
  RETURN current_setting('app.current_tenant_id', true)::UUID;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get current user_id from session
CREATE OR REPLACE FUNCTION current_user_id()
RETURNS UUID AS $$
BEGIN
  RETURN current_setting('app.current_user_id', true)::UUID;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS Policies for tenants
-- Users can only see their own tenant
CREATE POLICY tenant_isolation ON tenants
  FOR ALL
  USING (id = current_tenant_id());

-- RLS Policies for auth.users
-- Users can only see users in their own tenant
CREATE POLICY user_tenant_isolation ON auth.users
  FOR ALL
  USING (tenant_id = current_tenant_id());

-- Users can see their own record
CREATE POLICY user_self_access ON auth.users
  FOR SELECT
  USING (id = current_user_id());

-- RLS Policies for content
-- Users can only see content in their tenant
CREATE POLICY content_tenant_isolation ON content
  FOR ALL
  USING (tenant_id = current_tenant_id());

-- Content owners can manage their own content
CREATE POLICY content_owner_access ON content
  FOR ALL
  USING (owner_id = current_user_id() AND tenant_id = current_tenant_id());

-- Public content can be viewed by anyone in the tenant (for public/unlisted)
CREATE POLICY content_public_view ON content
  FOR SELECT
  USING (
    tenant_id = current_tenant_id() AND
    (privacy_mode = 'public' OR privacy_mode = 'unlisted')
  );

-- RLS Policies for assets
-- Assets are accessible through content (tenant isolation)
CREATE POLICY assets_tenant_isolation ON assets
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM content
      WHERE content.id = assets.content_id
      AND content.tenant_id = current_tenant_id()
    )
  );

-- RLS Policies for viewer_sessions
-- Sessions are accessible through content (tenant isolation)
CREATE POLICY sessions_tenant_isolation ON viewer_sessions
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM content
      WHERE content.id = viewer_sessions.content_id
      AND content.tenant_id = current_tenant_id()
    )
  );

-- RLS Policies for video_events
CREATE POLICY video_events_tenant_isolation ON video_events
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM viewer_sessions vs
      JOIN content c ON c.id = vs.content_id
      WHERE vs.id = video_events.session_id
      AND c.tenant_id = current_tenant_id()
    )
  );

-- RLS Policies for doc_events
CREATE POLICY doc_events_tenant_isolation ON doc_events
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM viewer_sessions vs
      JOIN content c ON c.id = vs.content_id
      WHERE vs.id = doc_events.session_id
      AND c.tenant_id = current_tenant_id()
    )
  );

-- RLS Policies for notifications
-- Notifications are tenant-isolated
CREATE POLICY notifications_tenant_isolation ON notifications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM content
      WHERE content.id = notifications.content_id
      AND content.tenant_id = current_tenant_id()
    )
  );

-- Owners can see their own notifications
CREATE POLICY notifications_owner_access ON notifications
  FOR SELECT
  USING (
    owner_id = current_user_id() AND
    EXISTS (
      SELECT 1 FROM content
      WHERE content.id = notifications.content_id
      AND content.tenant_id = current_tenant_id()
    )
  );

-- RLS Policies for engagement_aggregates
CREATE POLICY engagement_tenant_isolation ON engagement_aggregates
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM content
      WHERE content.id = engagement_aggregates.content_id
      AND content.tenant_id = current_tenant_id()
    )
  );

-- Function to set tenant context (called by application)
CREATE OR REPLACE FUNCTION set_tenant_context(p_tenant_id UUID, p_user_id UUID)
RETURNS void AS $$
BEGIN
  PERFORM set_config('app.current_tenant_id', p_tenant_id::text, false);
  PERFORM set_config('app.current_user_id', p_user_id::text, false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to automatically set tenant_id on content from owner
CREATE OR REPLACE FUNCTION set_content_tenant()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.tenant_id IS NULL THEN
    SELECT tenant_id INTO NEW.tenant_id
    FROM auth.users
    WHERE id = NEW.owner_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_content_tenant_trigger
BEFORE INSERT ON content
FOR EACH ROW
EXECUTE FUNCTION set_content_tenant();
