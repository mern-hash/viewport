# File Upload Fix

## Problem
The frontend was trying to upload files directly to Supabase Storage at `localhost:54321`, which doesn't exist in our local Docker setup.

## Solution Implemented

### Backend Changes
1. **Added Multer** for file upload handling
2. **New Upload Endpoint** (`POST /api/content/upload`):
   - Accepts file uploads via multipart/form-data
   - Stores files in `uploads/videos/` or `uploads/documents/` directories
   - Returns storage path for the uploaded file

3. **File Serving Endpoint** (`GET /api/content/file/:path`):
   - Serves uploaded files directly from the uploads directory
   - Used for viewing/downloading content

4. **Updated URL Endpoint** (`GET /api/content/url`):
   - Returns a URL pointing to the file serving endpoint
   - Works for both new format and legacy format

### Frontend Changes
1. **Updated Upload Service** (`uploadService.ts`):
   - Now uploads to backend API (`/api/content/upload`) instead of Supabase
   - Uses FormData for multipart uploads
   - Supports upload progress tracking

2. **Updated Document Upload Component**:
   - Added upload progress state and display
   - Shows progress bar during upload

## File Storage

Files are stored locally in:
- `uploads/videos/` - Video recordings
- `uploads/documents/` - PDF documents

**Note**: The `uploads/` directory is in `.gitignore` and won't be committed.

## How It Works Now

1. User selects file → Frontend creates FormData
2. File uploaded to `/api/content/upload` → Backend saves to `uploads/` directory
3. Backend returns `storage_path` → Frontend creates content record
4. When viewing content → Backend serves file from `/api/content/file/:path`

## Testing

1. Refresh your browser
2. Try uploading a PDF document
3. You should see:
   - Upload progress bar
   - File uploads successfully
   - Content appears in dashboard

## Next Steps

The upload should now work! If you see any errors, check:
- Backend is running on port 3001
- `uploads/` directory exists and is writable
- File size is under 100MB limit
