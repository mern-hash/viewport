-- Create storage bucket for content
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'content',
  'content',
  false,
  104857600, -- 100MB
  NULL
)
ON CONFLICT (id) DO NOTHING;

-- Set up storage policies (allow authenticated users to upload)
CREATE POLICY "Authenticated users can upload content"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'content');

CREATE POLICY "Authenticated users can read their content"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'content');

CREATE POLICY "Authenticated users can delete their content"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'content');

-- Allow service role full access
CREATE POLICY "Service role has full access"
ON storage.objects FOR ALL
TO service_role
USING (bucket_id = 'content')
WITH CHECK (bucket_id = 'content');
