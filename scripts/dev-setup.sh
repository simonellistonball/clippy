#!/bin/bash

# Clippy Development Setup Script

echo "🚀 Setting up Clippy development environment..."

# Install root dependencies
echo "📦 Installing root dependencies..."
npm install

# Build shared package
echo "🔨 Building shared package..."
npm run shared:build

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

echo "🐳 Starting development containers..."
npm run docker:dev:down
npm run docker:dev &

# Wait for containers to be ready
echo "⏳ Waiting for database to be ready..."
sleep 10

# Setup database
echo "🗄️  Setting up database..."
npm run db:setup

echo "✅ Development environment is ready!"
echo ""
echo "🌐 Backend API: http://localhost:3000"
echo "🗄️  Database Admin: npm run db:studio"
echo "📊 Health Check: curl http://localhost:3000/health"
echo ""
echo "To stop: npm run docker:dev:down"