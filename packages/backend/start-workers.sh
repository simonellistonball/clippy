#!/bin/bash

# Start Workers Script
# This script demonstrates starting different combinations of workers

set -e

echo "🚀 Starting Clippy Worker Management System"
echo "=========================================="

# Function to show usage
show_help() {
    echo "Usage: $0 [OPTION]"
    echo ""
    echo "Options:"
    echo "  dev       Start development workers (1 of each type)"
    echo "  minimal   Start minimal workers (1 Python speaker worker only)"
    echo "  standard  Start standard workers (2 Python, 2 TypeScript)"
    echo "  demo      Start demo with mixed workers"
    echo "  status    Show worker status"
    echo "  queues    Show queue statistics"
    echo "  stop      Stop all workers"
    echo "  help      Show this help message"
    echo ""
    echo "Custom workers:"
    echo "  You can also specify worker counts directly:"
    echo "  $0 --python-speakers 2 --ts-transcription 1 --ts-audio 1"
}

# Default to development mode if no args
MODE=${1:-dev}

case $MODE in
    "dev")
        echo "🔧 Starting development workers..."
        echo "  - 1 Python speaker analysis worker"
        echo "  - 1 TypeScript transcription worker"  
        echo "  - 1 TypeScript audio extraction worker"
        echo ""
        
        npm run workers start \
            --python-speakers 1 \
            --ts-transcription 1 \
            --ts-audio 1 \
            --redis-host localhost \
            --redis-port 6379
        ;;
        
    "minimal")
        echo "🏗️ Starting minimal workers..."
        echo "  - 1 Python speaker analysis worker"
        echo ""
        
        npm run workers start \
            --python-speakers 1 \
            --redis-host localhost \
            --redis-port 6379
        ;;
        
    "standard")
        echo "🏭 Starting standard workers..."
        echo "  - 2 Python speaker analysis workers"
        echo "  - 2 TypeScript transcription workers"
        echo "  - 2 TypeScript audio extraction workers"
        echo ""
        
        npm run workers start \
            --python-speakers 2 \
            --ts-transcription 2 \
            --ts-audio 2 \
            --redis-host localhost \
            --redis-port 6379
        ;;
        
    "demo")
        echo "🎬 Starting demo workers..."
        echo "  - 3 Python speaker analysis workers"
        echo "  - 1 TypeScript transcription worker"
        echo "  - 1 TypeScript audio extraction worker"
        echo ""
        
        npm run workers start \
            --python-speakers 3 \
            --ts-transcription 1 \
            --ts-audio 1 \
            --redis-host localhost \
            --redis-port 6379
        ;;
        
    "status")
        echo "📊 Worker Status:"
        npm run workers status
        ;;
        
    "queues")
        echo "📈 Queue Statistics:"
        npm run workers queues
        ;;
        
    "stop")
        echo "⏹️ Stopping all workers..."
        npm run workers stop
        ;;
        
    "help")
        show_help
        ;;
        
    --*)
        echo "🛠️ Starting custom worker configuration..."
        npm run workers start "$@"
        ;;
        
    *)
        echo "❌ Unknown option: $MODE"
        echo ""
        show_help
        exit 1
        ;;
esac