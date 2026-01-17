# 🚀 START HERE - ViewPulse Setup

Welcome! This guide will get you up and running in minutes.

## ✅ What's Already Done

- ✅ All code implemented and ready
- ✅ Dependencies installed (frontend & backend)
- ✅ Environment files created (`.env` files ready for your credentials)
- ✅ Setup scripts and tools ready

## 🎯 Your Next Steps (5-10 minutes)

### 1. Set Up Supabase

**Follow the detailed guide:** [`supabase-setup-guide.md`](./supabase-setup-guide.md)

**Quick version:**
1. Go to https://supabase.com → Create project
2. Run SQL migration: Copy/paste `supabase/migrations/001_initial_schema.sql` into SQL Editor
3. Create storage bucket: Name `content`, make it **private**
4. Get API keys: Settings → API → Copy URL, anon key, and service_role key

### 2. Add Credentials to .env Files

**Edit `frontend/.env`:**
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
VITE_API_URL=http://localhost:3001
```

**Edit `backend/.env`:**
```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
PORT=3001
FRONTEND_URL=http://localhost:3000
```

### 3. Verify Setup

```bash
# Check environment variables
npm run check-env

# Test Supabase connection (after adding credentials)
npm run verify-supabase
```

### 4. Start the App! 🎉

**Terminal 1:**
```bash
npm run dev:backend
```

**Terminal 2:**
```bash
npm run dev:frontend
```

**Then visit:** http://localhost:3000

## 📚 Helpful Documentation

- **Quick Start:** [`QUICKSTART.md`](./QUICKSTART.md) - 5-minute setup
- **Detailed Setup:** [`SETUP.md`](./SETUP.md) - Complete guide with troubleshooting
- **Supabase Guide:** [`supabase-setup-guide.md`](./supabase-setup-guide.md) - Step-by-step Supabase setup
- **Checklist:** [`SETUP_CHECKLIST.md`](./SETUP_CHECKLIST.md) - Track your progress

## 🛠️ Quick Commands Reference

```bash
npm run create-env        # Create .env files (already done)
npm run check-env         # Verify environment variables
npm run verify-supabase   # Test Supabase connection
npm run dev:backend      # Start backend
npm run dev:frontend     # Start frontend
```

## ❓ Need Help?

1. Check [`SETUP.md`](./SETUP.md) troubleshooting section
2. Verify environment variables: `npm run check-env`
3. Test Supabase: `npm run verify-supabase`
4. Review [`SETUP_CHECKLIST.md`](./SETUP_CHECKLIST.md) to see what's done

## 🎉 You're Almost There!

Just add your Supabase credentials and you're ready to go!

---

**Next:** Open [`supabase-setup-guide.md`](./supabase-setup-guide.md) and follow the steps.
