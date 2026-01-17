#!/bin/bash

echo "📝 Creating .env files from examples..."
echo ""

# Frontend .env
if [ ! -f "frontend/.env" ]; then
    if [ -f "frontend/.env.example" ]; then
        cp frontend/.env.example frontend/.env
        echo "✅ Created frontend/.env"
    else
        echo "⚠️  frontend/.env.example not found, creating empty frontend/.env"
        cat > frontend/.env << EOF
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_API_URL=http://localhost:3001
EOF
        echo "✅ Created frontend/.env (empty)"
    fi
else
    echo "ℹ️  frontend/.env already exists, skipping"
fi

# Backend .env
if [ ! -f "backend/.env" ]; then
    if [ -f "backend/.env.example" ]; then
        cp backend/.env.example backend/.env
        echo "✅ Created backend/.env"
    else
        echo "⚠️  backend/.env.example not found, creating empty backend/.env"
        cat > backend/.env << EOF
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
PORT=3001
FRONTEND_URL=http://localhost:3000
EOF
        echo "✅ Created backend/.env (empty)"
    fi
else
    echo "ℹ️  backend/.env already exists, skipping"
fi

echo ""
echo "✅ .env files created!"
echo ""
echo "📋 Next: Edit the .env files and add your Supabase credentials:"
echo "   - frontend/.env"
echo "   - backend/.env"
echo ""
