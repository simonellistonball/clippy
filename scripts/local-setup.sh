#!/bin/bash

# Local development setup without Docker
# Requires PostgreSQL and Redis to be installed locally

echo "🚀 Setting up Clippy for local development..."

# Install root dependencies
echo "📦 Installing dependencies..."
npm install

# Build shared package
echo "🔨 Building shared package..."
npm run shared:build

# Test the imports
echo "🧪 Testing imports..."
node test-import.js

# Generate Prisma client
echo "🔧 Generating Prisma client..."
cd packages/backend
npm run db:generate
cd ../..

# Copy environment file
if [ ! -f packages/backend/.env ]; then
    echo "📄 Creating environment file..."
    cp packages/backend/.env.example packages/backend/.env
    echo "⚠️  Please update packages/backend/.env with your database URL"
fi

echo "✅ Local setup complete!"
echo ""
echo "Next steps:"
echo "1. Make sure PostgreSQL is running on localhost:5432"
echo "2. Update packages/backend/.env with your database URL"
echo "3. Run: npm run db:setup"
echo "4. Run: npm run backend:dev"