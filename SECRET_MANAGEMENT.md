# Secret Management Guide

Complete guide for managing all secrets and environment variables in ViewPulse.

## Overview

All sensitive configuration values, API keys, and secrets are managed through environment variables. This ensures:
- ✅ No hardcoded secrets in code
- ✅ Different configurations for dev/staging/production
- ✅ Easy deployment across environments
- ✅ Security best practices

## Environment Files

### Frontend (`frontend/.env`)
- **Template**: `frontend/.env.example`
- **Required Variables**: See below
- **Note**: Vite requires `VITE_` prefix for environment variables

### Backend (`backend/.env`)
- **Template**: `backend/.env.example`
- **Required Variables**: See below
- **Note**: Loaded via `dotenv` package

## Required Environment Variables

### Frontend (Required)

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API URL | `http://localhost:3001` |
| `VITE_SUPABASE_URL` | Supabase project URL | `https://xxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase anonymous key | `eyJhbGci...` |

### Backend (Required)

| Variable | Description | Example |
|----------|-------------|---------|
| `SUPABASE_URL` | Supabase project URL | `https://xxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (SECRET) | `eyJhbGci...` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:port/db` |
| `PORT` | Server port | `3001` |
| `FRONTEND_URL` | Frontend URL (for CORS) | `http://localhost:3000` |

## Optional Environment Variables

### Frontend (Optional)

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_APP_NAME` | - | Application name |
| `VITE_ENV` | `development` | Environment (dev/staging/prod) |
| `VITE_DEBUG` | `false` | Enable debug mode |
| `VITE_TOKEN_KEY` | `viewpulse_token` | LocalStorage key for token |
| `VITE_USER_KEY` | `viewpulse_user` | LocalStorage key for user |
| `VITE_PDF_WORKER_CDN` | Auto | PDF.js worker CDN URL |
| `VITE_STORAGE_BUCKET_NAME` | `content` | Storage bucket name |
| `VITE_WS_URL` | - | WebSocket URL (if different) |
| `VITE_DEBUG_ENDPOINT` | - | Debug instrumentation endpoint |

### Backend (Optional)

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | Node environment |
| `API_URL` | Auto | Backend API URL (for file URLs) |
| `STORAGE_BUCKET_NAME` | `content` | Supabase storage bucket |
| `STORAGE_SIGNED_URL_EXPIRES_IN` | `3600` | Signed URL expiration (seconds) |
| `AUTH_TOKEN_PREFIX` | `local_` | Token prefix for local auth |
| `JWT_SECRET` | - | JWT secret (if using JWT) |
| `JWT_EXPIRES_IN` | `86400` | JWT expiration (seconds) |
| `DB_POOL_MAX` | `20` | Database pool max connections |
| `DB_POOL_IDLE_TIMEOUT` | `30000` | DB pool idle timeout (ms) |
| `DB_POOL_CONNECTION_TIMEOUT` | `2000` | DB connection timeout (ms) |
| `MAX_FILE_SIZE` | `104857600` | Max file size (100MB) |
| `ALLOWED_FILE_TYPES` | - | Allowed MIME types (comma-separated) |
| `UPLOAD_DIR` | `uploads` | Upload directory |
| `WS_CORS_ORIGINS` | - | WebSocket CORS origins |
| `RATE_LIMIT_ENABLED` | `false` | Enable rate limiting |
| `LOG_LEVEL` | `info` | Log level (error/warn/info/debug) |
| `DEBUG` | `false` | Enable debug mode |
| `DEBUG_ENDPOINT` | - | Debug instrumentation endpoint |

## Setup Instructions

### 1. Create Environment Files

```bash
# Frontend
cp frontend/.env.example frontend/.env

# Backend
cp backend/.env.example backend/.env
```

### 2. Fill in Required Values

**Frontend `.env`:**
```env
VITE_API_URL=http://localhost:3001
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

**Backend `.env`:**
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
DATABASE_URL=postgresql://user:pass@host:port/db
PORT=3001
FRONTEND_URL=http://localhost:3000
```

### 3. Verify Configuration

```bash
node check-env.js
```

This will check all required variables and show optional ones.

## Security Best Practices

### 1. Never Commit `.env` Files

✅ Already in `.gitignore`:
- `frontend/.env`
- `backend/.env`
- `*.env`

### 2. Use Different Values Per Environment

- **Development**: Local values, can be less secure
- **Staging**: Similar to production but separate
- **Production**: Strong secrets, proper URLs

### 3. Rotate Secrets Regularly

- Change Supabase keys if compromised
- Rotate database passwords
- Update JWT secrets periodically

### 4. Use Secret Management Services (Production)

For production, consider:
- **AWS Secrets Manager**
- **HashiCorp Vault**
- **Azure Key Vault**
- **Google Secret Manager**

### 5. Environment-Specific Files

You can use:
- `.env.development`
- `.env.staging`
- `.env.production`

And load them based on `NODE_ENV` or `VITE_ENV`.

## Secret Categories

### 🔴 Critical Secrets (Never Expose)

- `SUPABASE_SERVICE_ROLE_KEY` - Full database access
- `DATABASE_URL` - Contains database password
- `JWT_SECRET` - Token signing secret
- Any password or private key

### 🟡 Sensitive (Handle Carefully)

- `SUPABASE_URL` - Project identifier
- `VITE_SUPABASE_ANON_KEY` - Public but should be protected
- `AUTH_TOKEN_PREFIX` - Security through obscurity

### 🟢 Public (Safe to Expose)

- `VITE_API_URL` - Public API endpoint
- `VITE_APP_NAME` - Application name
- `PORT` - Server port (if public)

## Environment Variable Usage in Code

### Frontend (Vite)

```typescript
// Access environment variables
const apiUrl = import.meta.env.VITE_API_URL
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL

// With fallback
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001'
```

### Backend (Node.js)

```typescript
// Access environment variables
const port = process.env.PORT
const dbUrl = process.env.DATABASE_URL

// With fallback
const port = process.env.PORT || 3001
```

## Validation

### Automatic Validation

Run the environment checker:
```bash
node check-env.js
```

### Manual Validation

Check that:
- ✅ All required variables are set
- ✅ URLs are correct (no trailing slashes)
- ✅ Keys are complete (JWT keys are long)
- ✅ No extra spaces or quotes
- ✅ Database URL format is correct

## Troubleshooting

### "Missing environment variables" Error

1. Check `.env` files exist
2. Verify variable names (case-sensitive)
3. Check for typos
4. Ensure no extra spaces

### "Invalid Supabase URL" Error

- Remove trailing slash
- Use `https://` not `http://`
- Verify project URL from Supabase dashboard

### "Database connection failed"

- Check `DATABASE_URL` format
- Verify database is running
- Check network connectivity
- Verify credentials

### Frontend Variables Not Loading

- Ensure `VITE_` prefix
- Restart dev server after changes
- Check for typos in variable names
- Verify `.env` file location

## Production Deployment

### Docker

Use environment variables in `docker-compose.yml`:
```yaml
environment:
  - SUPABASE_URL=${SUPABASE_URL}
  - DATABASE_URL=${DATABASE_URL}
```

### Cloud Platforms

**Vercel/Netlify (Frontend):**
- Add variables in dashboard
- Use `VITE_` prefix

**Railway/Render (Backend):**
- Add variables in dashboard
- No prefix needed

### Linux Server

1. Create `.env` files on server
2. Use `export` in shell scripts
3. Or use systemd environment files
4. Protect with proper file permissions:
   ```bash
   chmod 600 .env
   ```

## Migration Checklist

When moving to environment variables:

- [ ] Identify all hardcoded values
- [ ] Create `.env.example` files
- [ ] Update code to use `process.env` / `import.meta.env`
- [ ] Add fallbacks for optional values
- [ ] Update documentation
- [ ] Test in all environments
- [ ] Verify `.env` in `.gitignore`
- [ ] Update deployment scripts

## Quick Reference

### Check Environment
```bash
node check-env.js
```

### Create from Examples
```bash
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
```

### View Current Values (Backend)
```bash
cd backend
node -e "require('dotenv').config(); console.log(process.env)"
```

### View Current Values (Frontend)
```bash
# In browser console
console.log(import.meta.env)
```

## Support

For issues:
1. Run `node check-env.js`
2. Check this guide
3. Review `.env.example` files
4. Verify `.env` files exist and are readable

---

**Last Updated**: All secrets now managed via environment variables ✅
