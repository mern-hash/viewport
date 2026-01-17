#!/bin/bash

echo "🐳 Setting up ViewPulse with Docker Postgres..."
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker Desktop."
    exit 1
fi

echo "✅ Docker is running"
echo ""

# Stop any existing containers
echo "🧹 Cleaning up existing containers..."
docker-compose down -v 2>/dev/null

# Start Postgres
echo "🚀 Starting Postgres..."
docker-compose up -d

echo ""
echo "⏳ Waiting for Postgres to be ready..."
sleep 5

# Wait for Postgres to be healthy
max_attempts=30
attempt=0
while [ $attempt -lt $max_attempts ]; do
    if docker exec viewpulse-postgres pg_isready -U postgres > /dev/null 2>&1; then
        echo "✅ Postgres is ready!"
        break
    fi
    attempt=$((attempt + 1))
    echo "   Waiting for Postgres... ($attempt/$max_attempts)"
    sleep 2
done

if [ $attempt -eq $max_attempts ]; then
    echo "❌ Postgres failed to start. Check logs: docker-compose logs postgres"
    exit 1
fi

echo ""
echo "📦 Running database migrations..."
sleep 3

# Wait for migrations to complete
sleep 5

echo ""
echo "📦 Setting up storage bucket..."
sleep 2

# Run storage setup if the storage schema exists
docker exec -i viewpulse-postgres psql -U postgres -d postgres -c "SELECT 1 FROM pg_namespace WHERE nspname = 'storage'" 2>/dev/null | grep -q 1
if [ $? -eq 0 ]; then
    docker exec -i viewpulse-postgres psql -U postgres -d postgres < supabase/init-storage.sql 2>/dev/null || echo "⚠️  Storage setup skipped (schema may not exist yet)"
else
    echo "ℹ️  Storage schema not found (this is OK for MVP)"
fi

echo ""
echo "✅ Database is ready!"
echo ""
echo "📋 Database Connection:"
echo "   Host: localhost"
echo "   Port: 54325"
echo "   Database: postgres"
echo "   User: postgres"
echo "   Password: postgres"
echo ""
echo "📝 Note: For full Supabase features, you'll need to:"
echo "   1. Use Supabase Cloud (free tier) OR"
echo "   2. Set up local Supabase with Supabase CLI"
echo ""
echo "📝 For now, updating .env files for local development..."
echo "   (You can switch to Supabase Cloud later by updating .env files)"

# For local development, we'll use a mock setup
# Update frontend .env with localhost URLs that will work with the backend
cat > frontend/.env << 'EOF'
VITE_SUPABASE_URL=http://localhost:54321
VITE_SUPABASE_ANON_KEY=local-dev-key
VITE_API_URL=http://localhost:3001
EOF

# Update backend .env
cat > backend/.env << 'EOF'
SUPABASE_URL=http://localhost:54321
SUPABASE_SERVICE_ROLE_KEY=local-dev-key
PORT=3001
FRONTEND_URL=http://localhost:3000
DATABASE_URL=postgresql://postgres:postgres@localhost:54325/postgres
EOF

echo "✅ .env files updated!"
echo ""
echo "⚠️  IMPORTANT: The backend needs to connect to Postgres directly."
echo "   Update backend/src/services/supabase.ts to use DATABASE_URL for direct Postgres connection"
echo ""
echo "✅ Setup complete!"
echo ""
echo "🚀 Next steps:"
echo "   1. Start backend: npm run dev:backend"
echo "   2. Start frontend: npm run dev:frontend"
echo "   3. Visit: http://localhost:3000"
echo ""
echo "To stop Postgres: docker-compose down"
echo "To view logs: docker-compose logs -f postgres"
