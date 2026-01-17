# Authentication Fix - Local Development

## Problem
The frontend was trying to connect to Supabase Auth at `localhost:54321`, which doesn't exist in our local Docker setup.

## Solution
Implemented a local authentication system that works with our Postgres database:

### Backend Changes
1. **New Auth Route** (`backend/src/routes/auth.ts`):
   - `/api/auth/signup` - Create new user
   - `/api/auth/signin` - Sign in existing user
   - `/api/auth/user` - Get current user

2. **Updated Auth Middleware** (`backend/src/middleware/auth.ts`):
   - Now validates local tokens instead of Supabase tokens
   - Tokens are in format: `local_{userId}`

3. **Database Migration** (`supabase/migrations/002_auth_users.sql`):
   - Created `auth.users` table
   - Stores email and encrypted password

### Frontend Changes
1. **New Auth Service** (`frontend/src/services/authService.ts`):
   - Handles sign up, sign in, sign out
   - Stores token in localStorage
   - Manages auth state

2. **Updated Auth Context** (`frontend/src/contexts/AuthContext.tsx`):
   - Uses new auth service instead of Supabase client
   - Works with local backend API

3. **Updated API Service** (`frontend/src/services/api.ts`):
   - Uses auth service tokens instead of Supabase session

## How It Works

1. **Sign Up**: User creates account → Backend creates user in `auth.users` → Returns token
2. **Sign In**: User provides credentials → Backend validates → Returns token
3. **Authenticated Requests**: Frontend sends token in `Authorization: Bearer local_{userId}` header
4. **Backend Validation**: Middleware extracts userId from token and validates against database

## Testing

1. Refresh the browser at http://localhost:3000
2. Try signing up with a new account
3. Should work without connection errors!

## Notes

- Tokens are simple strings for local dev (not JWT)
- In production, you'd want to use proper JWT tokens
- Password hashing uses bcrypt (same as before)
- All auth data is stored in Postgres `auth.users` table
