# Supabase Setup Guide

This guide will help you set up your Supabase project step-by-step.

## Step 1: Create Supabase Project

1. Go to [https://supabase.com](https://supabase.com)
2. Click **"Start your project"** or **"Sign in"**
3. If new, sign up with GitHub, Google, or email
4. Click **"New Project"**
5. Fill in the form:
   - **Organization**: Select or create one
   - **Name**: `ViewPulse` (or any name)
   - **Database Password**: Choose a strong password ⚠️ **Save this!**
   - **Region**: Choose closest to you
   - **Pricing Plan**: Free tier is fine for MVP
6. Click **"Create new project"**
7. Wait 2-3 minutes for project to initialize

## Step 2: Run Database Migration

1. In your Supabase Dashboard, click **"SQL Editor"** in the left sidebar
2. Click **"New query"** button
3. Open the file: `supabase/migrations/001_initial_schema.sql`
4. Copy **ALL** the SQL content (Ctrl/Cmd + A, then Ctrl/Cmd + C)
5. Paste into the Supabase SQL Editor (Ctrl/Cmd + V)
6. Click **"Run"** button (or press Ctrl/Cmd + Enter)
7. You should see: ✅ **"Success. No rows returned"**

**Verify tables were created:**
- Go to **"Table Editor"** in left sidebar
- You should see these tables:
  - `content`
  - `assets`
  - `viewer_sessions`
  - `video_events`
  - `doc_events`
  - `notifications`
  - `engagement_aggregates`

## Step 3: Create Storage Bucket

1. In Supabase Dashboard, click **"Storage"** in left sidebar
2. Click **"New bucket"** button
3. Fill in:
   - **Name**: `content` (exactly this name, lowercase)
   - **Public bucket**: ❌ **Unchecked** (must be private)
   - **File size limit**: `100` MB (or your preference)
   - **Allowed MIME types**: Leave empty (allows all types)
4. Click **"Create bucket"**
5. Verify bucket appears in the list

## Step 4: Get API Keys

1. In Supabase Dashboard, click **"Settings"** (gear icon) in left sidebar
2. Click **"API"** under Project Settings
3. You'll see several values. Copy these:

### For Frontend (.env):
- **Project URL**: Copy the URL (e.g., `https://xxxxx.supabase.co`)
  → Goes in `VITE_SUPABASE_URL`
- **anon public key**: Copy the key that starts with `eyJ...`
  → Goes in `VITE_SUPABASE_ANON_KEY`

### For Backend (.env):
- **Project URL**: Same as above
  → Goes in `SUPABASE_URL`
- **service_role key**: ⚠️ **SECRET!** Copy the key that starts with `eyJ...`
  → Goes in `SUPABASE_SERVICE_ROLE_KEY`
  → Click "Reveal" if it's hidden

## Step 5: Configure Environment Variables

1. Open `frontend/.env` in your editor
2. Paste your values:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   VITE_API_URL=http://localhost:3001
   ```

3. Open `backend/.env` in your editor
4. Paste your values:
   ```env
   SUPABASE_URL=https://your-project-id.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   PORT=3001
   FRONTEND_URL=http://localhost:3000
   ```

5. Save both files

## Step 6: Verify Configuration

Run the environment checker:

```bash
npm run check-env
```

You should see all ✅ green checkmarks.

## Troubleshooting

### "Project not found" or connection errors
- Double-check the Project URL (no trailing slash)
- Verify you copied the entire key (they're long!)
- Make sure there are no extra spaces or quotes

### "Bucket not found" errors
- Verify bucket name is exactly `content` (lowercase)
- Check that bucket exists in Storage section
- Ensure bucket is **private** (not public)

### "Table doesn't exist" errors
- Go back to SQL Editor and verify migration ran
- Check Table Editor to see if tables exist
- Try running the migration SQL again

### "Permission denied" errors
- Verify you're using `service_role` key in backend (not `anon` key)
- Check that storage bucket policies allow access
- Ensure you're using the correct project

## Security Notes

⚠️ **Never commit .env files to git!**
- They're already in `.gitignore`
- The `service_role` key has full database access
- Keep these keys secret

## Next Steps

After completing this setup:
1. Run `npm run check-env` to verify
2. Start backend: `npm run dev:backend`
3. Start frontend: `npm run dev:frontend`
4. Visit http://localhost:3000
5. Sign up and test!
