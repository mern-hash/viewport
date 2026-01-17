# Setup Checklist

Use this checklist to track your setup progress.

## ✅ Phase 1: Initial Setup

- [ ] Node.js 18+ installed (`node -v` should show v18+)
- [ ] Dependencies installed (`npm run install:all`)
- [ ] .env files created (`npm run create-env`)

## ✅ Phase 2: Supabase Setup

- [ ] Supabase account created
- [ ] New project created in Supabase
- [ ] Database migration run (SQL Editor → run `001_initial_schema.sql`)
- [ ] Storage bucket "content" created (private)
- [ ] API keys copied from Settings → API

## ✅ Phase 3: Environment Configuration

- [ ] `frontend/.env` filled with Supabase URL and anon key
- [ ] `backend/.env` filled with Supabase URL and service_role key
- [ ] Environment variables verified (`npm run check-env`)

## ✅ Phase 4: Verification

- [ ] Supabase connection verified (`npm run verify-supabase`)
- [ ] Database tables exist (check Table Editor)
- [ ] Storage bucket exists and is private
- [ ] Service role key works

## ✅ Phase 5: Start Application

- [ ] Backend server started (`npm run dev:backend`)
- [ ] Frontend server started (`npm run dev:frontend`)
- [ ] Application accessible at http://localhost:3000
- [ ] Can sign up / log in
- [ ] Can create a recording
- [ ] Can upload a document

## Troubleshooting Quick Reference

| Issue | Solution |
|-------|----------|
| "Missing environment variables" | Run `npm run create-env` then fill in values |
| "Table doesn't exist" | Run migration SQL in Supabase SQL Editor |
| "Bucket not found" | Create "content" bucket in Storage (private) |
| "Connection failed" | Check Supabase URL and keys in .env files |
| "Port already in use" | Change PORT in backend/.env |
| "CORS error" | Check FRONTEND_URL in backend/.env |

## Next Steps After Setup

1. Test video recording
2. Test document upload
3. Test sharing links
4. Test analytics dashboard
5. Test notifications

## Helpful Commands

```bash
# Create .env files
npm run create-env

# Check environment variables
npm run check-env

# Verify Supabase setup
npm run verify-supabase

# Start development servers
npm run dev:backend   # Terminal 1
npm run dev:frontend  # Terminal 2
```
