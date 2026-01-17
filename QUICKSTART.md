# ViewPulse Quick Start

Get up and running in 5 minutes!

## Prerequisites

- Node.js 18+ installed
- Supabase account (free at https://supabase.com)

## Quick Setup

### 1. Install Dependencies

```bash
npm run install:all
```

Or use the setup script:
```bash
chmod +x setup.sh && ./setup.sh
```

### 2. Supabase Setup (5 minutes)

1. **Create Project**: Go to https://supabase.com → New Project
2. **Run Migration**: 
   - Open Supabase Dashboard → SQL Editor
   - Copy/paste content from `supabase/migrations/001_initial_schema.sql`
   - Click Run
3. **Create Bucket**:
   - Go to Storage → New Bucket
   - Name: `content`
   - Public: ❌ Unchecked
4. **Get Keys**:
   - Settings → API
   - Copy Project URL, anon key, and service_role key

### 3. Configure Environment

**Frontend** (`frontend/.env`):
```env
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_API_URL=http://localhost:3001
```

**Backend** (`backend/.env`):
```env
SUPABASE_URL=your-project-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
PORT=3001
FRONTEND_URL=http://localhost:3000
```

### 4. Start Development Servers

**Terminal 1 - Backend:**
```bash
npm run dev:backend
```

**Terminal 2 - Frontend:**
```bash
npm run dev:frontend
```

### 5. Open Application

Visit http://localhost:3000 and sign up!

## What's Next?

- 📹 Record your first video
- 📄 Upload a document
- 📊 Check analytics
- 🔔 See real-time notifications

For detailed setup instructions, see [SETUP.md](./SETUP.md)
