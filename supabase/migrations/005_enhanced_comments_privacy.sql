-- Update privacy_mode to include new options: public, private, comment_access
-- First drop the existing constraint
ALTER TABLE content DROP CONSTRAINT IF EXISTS content_privacy_mode_check;

-- Add new constraint with updated values
ALTER TABLE content ADD CONSTRAINT content_privacy_mode_check 
  CHECK (privacy_mode IN ('public', 'private', 'comment_access', 'password', 'unlisted'));

-- Drop the password constraint temporarily and recreate it
ALTER TABLE content DROP CONSTRAINT IF EXISTS password_required_for_protected;
ALTER TABLE content ADD CONSTRAINT password_required_for_protected CHECK (
  (privacy_mode = 'password' AND password_hash IS NOT NULL) OR
  (privacy_mode != 'password')
);

-- Add selected_text column to comments for text selection feature
ALTER TABLE comments ADD COLUMN IF NOT EXISTS selected_text TEXT;

-- Add position data for highlighting the selected text
ALTER TABLE comments ADD COLUMN IF NOT EXISTS selection_start INTEGER;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS selection_end INTEGER;

-- Add quote_context to store surrounding text for context
ALTER TABLE comments ADD COLUMN IF NOT EXISTS quote_context TEXT;

-- Index for faster lookups by selected text
CREATE INDEX IF NOT EXISTS idx_comments_selected_text ON comments(content_id, page_number) WHERE selected_text IS NOT NULL;
