# ViewPulse Setup Guide

Complete step-by-step guide to set up ViewPulse on your local machine.

## Prerequisites

- Node.js 18+ and npm
- A Supabase account (free tier works)

## Step 1: Install Dependencies

Run the setup script:

```bash
chmod +x setup.sh
./setup.sh
```

Or manually:

```bash
# Install frontend dependencies
cd frontend
npm install
cd ..

# Install backend dependencies
cd backend
npm install
cd ..
```

## Step 2: Set Up Supabase

### 2.1 Create Supabase Project

1. Go to [https://supabase.com](https://supabase.com)
2. Sign up or log in
3. Click "New Project"
4. Fill in:
   - **Name**: ViewPulse (or any name)
   - **Database Password**: Choose a strong password (save it!)
   - **Region**: Choose closest to you
5. Click "Create new project"
6. Wait for project to be ready (2-3 minutes)

### 2.2 Run Database Migration

1. In Supabase Dashboard, go to **SQL Editor**
2. Click **New Query**
3. Open `supabase/migrations/001_initial_schema.sql` from this project
4. Copy the entire SQL content
5. Paste into Supabase SQL Editor
6. Click **Run** (or press Cmd/Ctrl + Enter)
7. Verify success message

### 2.3 Create Storage Bucket

1. In Supabase Dashboard, go to **Storage**
2. Click **New bucket**
3. Configure:
   - **Name**: `content`
   - **Public bucket**: ❌ Unchecked (private)
   - **File size limit**: 100MB (or your preference)
   - **Allowed MIME types**: Leave empty (allows all)
4. Click **Create bucket**

### 2.4 Get API Keys

1. In Supabase Dashboard, go to **Settings** → **API**
2. Copy the following values:
   - **Project URL** (e.g., `https://xxxxx.supabase.co`)
   - **anon/public key** (starts with `eyJ...`)
   - **service_role key** (starts with `eyJ...`) - Keep this secret!

## Step 3: Configure Environment Variables

### Frontend Configuration

1. Copy the example file:
   ```bash
   cd frontend
   cp .env.example .env
   ```

2. Edit `frontend/.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key-here
   VITE_API_URL=http://localhost:3001
   ```

### Backend Configuration

1. Copy the example file:
   ```bash
   cd backend
   cp .env.example .env
   ```

2. Edit `backend/.env`:
   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
   PORT=3001
   FRONTEND_URL=http://localhost:3000
   ```

**⚠️ Important**: Never commit `.env` files to git! They're already in `.gitignore`.

## Step 4: Start the Application

### Terminal 1 - Backend Server

```bash
cd backend
npm run dev
```

You should see:
```
Server running on port 3001
```

### Terminal 2 - Frontend Development Server

```bash
cd frontend
npm run dev
```

You should see:
```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:3000/
  ➜  Network: use --host to expose
```

## Step 5: Verify Setup

Before starting, verify your Supabase configuration:

```bash
npm run verify-supabase
```

This will check:
- ✅ Environment variables are set
- ✅ Database connection works
- ✅ Tables exist
- ✅ Storage bucket exists
- ✅ Service role key is valid

## Step 6: Access the Application

1. Open your browser to [http://localhost:3000](http://localhost:3000)
2. Sign up with a new account
3. Start creating content!

## Quick Setup Summary

For a complete automated setup experience:

```bash
# 1. Install dependencies
npm run install:all

# 2. Create .env files
npm run create-env

# 3. Fill in Supabase credentials in .env files
#    (Follow supabase-setup-guide.md)

# 4. Verify setup
npm run verify-supabase

# 5. Start servers
npm run dev:backend   # Terminal 1
npm run dev:frontend  # Terminal 2
```

## Troubleshooting

### "Missing Supabase environment variables"

- Check that `.env` files exist in both `frontend/` and `backend/`
- Verify the values are correct (no extra spaces, quotes, etc.)
- Restart the dev servers after changing `.env` files

### "Failed to create signed URL"

- Verify the storage bucket `content` exists
- Check that the bucket is private (not public)
- Ensure `SUPABASE_SERVICE_ROLE_KEY` is correct (not the anon key)

### "Database error" or "Table doesn't exist"

- Verify the migration SQL ran successfully
- Check Supabase SQL Editor for any errors
- Try running the migration again

### "Port already in use"

- Change `PORT` in `backend/.env` to a different port (e.g., 3002)
- Update `VITE_API_URL` in `frontend/.env` to match

### CORS errors

- Ensure `FRONTEND_URL` in `backend/.env` matches your frontend URL
- Check that backend server is running

## Verification Checklist

- [ ] Dependencies installed (`node_modules/` exists in both folders)
- [ ] Supabase project created
- [ ] Database migration executed successfully
- [ ] Storage bucket `content` created
- [ ] Frontend `.env` configured
- [ ] Backend `.env` configured
- [ ] Backend server running on port 3001
- [ ] Frontend server running on port 3000
- [ ] Can access http://localhost:3000
- [ ] Can sign up/login
- [ ] Can create a recording
- [ ] Can upload a document

## Next Steps After Setup

1. **Test video recording**: Create a test recording and verify upload
2. **Test document upload**: Upload a PDF and verify it displays
3. **Test sharing**: Share a link and verify it works
4. **Test analytics**: View analytics for created content
5. **Test notifications**: Open shared content and check notifications

## Production Deployment

For production deployment:

1. Build frontend: `cd frontend && npm run build`
2. Set production environment variables
3. Deploy backend to a hosting service (Railway, Render, etc.)
4. Deploy frontend to Vercel, Netlify, or similar
5. Update CORS settings in backend
6. Configure custom domain

## Support

If you encounter issues:
1. Check the browser console for errors
2. Check backend terminal for errors
3. Verify all environment variables are set correctly
4. Ensure Supabase project is active and not paused
