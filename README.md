# ViewPulse - Video & Document Sharing Platform

A Loom-like video and document sharing platform with real-time engagement tracking and analytics.

## Features

- **Video Recording**: Record screen, camera, and microphone with pause/resume controls
- **Document Sharing**: Upload and share PDF documents
- **Real-time Analytics**: Track viewer engagement, watch progress, and completion rates
- **Notifications**: Get notified when viewers interact with your content
- **Privacy Controls**: Public, unlisted, and password-protected sharing modes
- **Analytics Dashboard**: View detailed engagement metrics and viewer insights

## Tech Stack

- **Frontend**: React + TypeScript + Vite
- **Backend**: Express.js + TypeScript
- **Database**: Supabase (PostgreSQL)
- **Storage**: Supabase Storage
- **Auth**: Supabase Auth
- **Real-time**: Socket.io (WebSocket)

## Setup

### Prerequisites

- Node.js 18+ and npm
- Supabase account and project

### 1. Install Dependencies

**Option A: Use npm script (recommended)**
```bash
npm run install:all
```

**Option B: Use setup script**
```bash
chmod +x setup.sh
./setup.sh
```

**Option C: Manual installation**
```bash
# Install frontend dependencies
cd frontend
npm install

# Install backend dependencies
cd backend
npm install
```

### 2. Set Up Supabase

1. Create a new Supabase project
2. Run the migration file to create database schema:
   - Go to Supabase Dashboard > SQL Editor
   - Run the SQL from `supabase/migrations/001_initial_schema.sql`

3. Create a storage bucket:
   - Go to Storage in Supabase Dashboard
   - Create a bucket named `content` (public: false)

### 3. Environment Variables

**Frontend** (`frontend/.env`):
```
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_URL=http://localhost:3001
```

**Backend** (`backend/.env`):
```
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
PORT=3001
FRONTEND_URL=http://localhost:3000
```

### 4. Run the Application

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001

## Usage

1. **Sign Up/Login**: Create an account or sign in
2. **Create Content**:
   - Click "New Recording" to record a video
   - Click "Upload Document" to upload a PDF
3. **Share**: Copy the shareable link and share with viewers
4. **View Analytics**: Click "Analytics" on any content to see engagement metrics
5. **Notifications**: Click the bell icon to see real-time notifications

## Verify Setup

Check that all environment variables are configured:

```bash
npm run check-env
```

This will verify that both frontend and backend `.env` files have all required variables set.

## Project Structure

```
viewpulse/
├── frontend/          # React frontend application
│   ├── src/
│   │   ├── components/ # React components
│   │   ├── pages/     # Page components
│   │   ├── hooks/     # Custom React hooks
│   │   ├── services/  # API and service integrations
│   │   └── utils/     # Utility functions
│   └── package.json
├── backend/           # Express backend API
│   ├── src/
│   │   ├── routes/    # API routes
│   │   ├── services/  # Business logic services
│   │   ├── middleware/# Express middleware
│   │   └── utils/     # Utility functions
│   └── package.json
├── supabase/
│   └── migrations/    # Database migration files
└── README.md
```

## Key Features Implementation

### Video Recording
- Uses MediaRecorder API for screen capture
- Supports screen/window/tab selection
- Optional camera and microphone
- Auto-upload to Supabase Storage

### Analytics Tracking
- Tracks video playhead position and milestones (10%, 25%, 50%, 75%, 90%, 100%)
- Tracks document page views and scroll depth
- Unique viewer deduplication
- Real-time progress updates

### Notifications
- WebSocket-based real-time notifications
- Email notifications (placeholder - integrate with SendGrid/Resend)
- Notification center UI

### Privacy & Access Control
- Public: Anyone with the link can view
- Unlisted: Only those with the link can view
- Password Protected: Requires password to view

## Development

### Frontend Development
```bash
cd frontend
npm run dev      # Start dev server
npm run build    # Build for production
npm run preview  # Preview production build
```

### Backend Development
```bash
cd backend
npm run dev      # Start dev server with hot reload
npm run build    # Build TypeScript
npm start        # Run production build
```

## Notes

- Video files are stored as WebM format (can be transcoded to MP4/HLS later)
- PDF viewer uses react-pdf library
- Analytics events are batched and sent every 5 seconds
- Anonymous viewers are tracked using localStorage-based IDs
- Signed URLs expire after 1 hour (configurable)

## Future Enhancements (Phase 2)

- Team workspaces and roles
- AI transcript and summary generation
- Comments and timestamp notes
- Slack/webhook integrations
- Advanced privacy controls (domain allowlist, SSO)
- Heatmaps and richer engagement analytics
