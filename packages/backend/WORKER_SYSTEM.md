# Clippy Worker Management System

This document describes the flexible worker management system that can run any number of Python or TypeScript workers.

## Overview

The Clippy worker system supports:
- **Python workers** for AI-intensive tasks (speaker analysis, advanced ML)
- **TypeScript workers** for general processing (transcription, audio extraction)
- **Dynamic scaling** - start/stop workers on demand
- **Multi-worker management** - run multiple workers of different types
- **Docker deployment** with automatic scaling
- **Health monitoring** and automatic restart

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   TypeScript    │    │     Python      │    │     Redis       │
│    Backend      │    │    Workers      │    │    Message      │
│      API        │    │                 │    │     Queue       │
│                 │    │ ┌─────────────┐ │    │                 │
│ ┌─────────────┐ │    │ │Speaker Anal.│ │    │ ┌─────────────┐ │
│ │Job Queue    │ │◄──►│ │   Worker    │ │◄──►│ │ Bull Queues │ │
│ │Service      │ │    │ └─────────────┘ │    │ └─────────────┘ │
│ └─────────────┘ │    │ ┌─────────────┐ │    │                 │
│                 │    │ │  PyAnnote   │ │    │                 │
│ ┌─────────────┐ │    │ │ SpeechBrain │ │    │                 │
│ │Transcription│ │    │ │  Workers    │ │    │                 │
│ │   Worker    │ │    │ └─────────────┘ │    │                 │
│ └─────────────┘ │    └─────────────────┘    └─────────────────┘
│ ┌─────────────┐ │
│ │Audio Extract│ │
│ │   Worker    │ │
│ └─────────────┘ │
└─────────────────┘
```

## Worker Types

### Python Workers
- **Speaker Analysis Worker**: PyAnnote + SpeechBrain for speaker diarization
- **Location**: `python/workers/speaker_analysis_worker.py`
- **Queue**: `clippy-speaker-analysis`
- **Dependencies**: PyAnnote.audio, SpeechBrain, torch, librosa

### TypeScript Workers  
- **Transcription Worker**: Whisper-based transcription
- **Audio Extraction Worker**: FFmpeg-based audio processing
- **Location**: `src/workers/`
- **Queues**: `clippy-transcription`, `clippy-audio-extraction`

## Quick Start

### 1. Start Development Workers
```bash
# Start 1 of each worker type
npm run workers:dev

# Or use the convenience script
bash start-workers.sh dev
```

### 2. Check Status
```bash
npm run workers:status
# or
bash start-workers.sh status
```

### 3. Monitor Queues
```bash
npm run workers:queues
# or  
bash start-workers.sh queues
```

### 4. Stop All Workers
```bash
npm run workers:stop
# or
bash start-workers.sh stop
```

## Worker Management CLI

### Start Workers
```bash
# Predefined configurations
npm run workers start --python-speakers 2 --ts-transcription 1 --ts-audio 1

# Custom configuration with JSON
npm run workers start --config '[{"id":"custom-worker","type":"python","script":"workers/speaker_analysis_worker.py","queue":"clippy-speaker-analysis"}]'
```

### Scale Workers
```bash
# Scale a specific queue to target count
npm run workers scale --queue clippy-speaker-analysis --count 3 --type python
npm run workers scale --queue clippy-transcription --count 2 --type typescript
```

### Worker Status
```bash
# All workers
npm run workers status

# Specific worker
npm run workers status --worker python-speaker-1
```

### Queue Statistics  
```bash
npm run workers queues
```

## Predefined Configurations

### Minimal (1 Python worker only)
```bash
bash start-workers.sh minimal
```

### Development (1 of each type)
```bash
bash start-workers.sh dev
```

### Standard (2 Python, 2 TypeScript)
```bash
bash start-workers.sh standard  
```

### High-Load (4 Python, 3 TypeScript)
```bash
bash start-workers.sh demo
```

## Docker Deployment

### Environment Variables
```env
# Worker scaling
WORKER_PRESET=standard
PYTHON_SPEAKER_WORKERS=2
TYPESCRIPT_WORKERS=2

# Required for AI workers
HUGGINGFACE_TOKEN=your_token_here
REDIS_HOST=redis
REDIS_PORT=6379
```

### Docker Compose
```bash
# Start all services including workers
docker-compose up

# Scale specific worker types
docker-compose up --scale python-speaker-worker=3
docker-compose up --scale typescript-workers=2
```

### Worker Presets
Set `WORKER_PRESET` environment variable:
- `minimal`: 1 Python speaker worker
- `dev`: 1 of each worker type
- `standard`: 2 Python, 2 TypeScript workers
- `high-load`: 4 Python, 3 TypeScript workers

## Configuration Files

### Worker Configuration (`worker-config.json`)
```json
{
  "development": {
    "workers": [
      {
        "id": "python-speaker-1",
        "type": "python",
        "script": "workers/speaker_analysis_worker.py",
        "queue": "clippy-speaker-analysis",
        "concurrency": 1
      }
    ]
  }
}
```

### Environment Configuration (`.env`)
```env
# Worker Management
WORKER_PRESET=standard
PYTHON_SPEAKER_WORKERS=2
TYPESCRIPT_WORKERS=2

# AI Services  
HUGGINGFACE_TOKEN=your_token
OPENAI_API_KEY=your_key

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
```

## Python Worker Setup

### 1. Install Dependencies
```bash
cd python
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Test Worker
```bash
cd python
source .venv/bin/activate
python workers/speaker_analysis_worker.py --help
```

### 3. Run Worker Manually
```bash
cd python
source .venv/bin/activate
python workers/speaker_analysis_worker.py --redis-host localhost --redis-port 6379
```

## TypeScript Worker Setup

### 1. Build Workers  
```bash
npm run build
```

### 2. Run Worker Manually
```bash
node dist/workers/transcription-worker.js
node dist/workers/audio-extraction-worker.js
```

## Monitoring & Health Checks

### Worker Status Monitoring
Workers report status every 30 seconds:
```
[2025-09-01T22:43:13.829Z] Workers: 1 running, 0 failed
```

### Automatic Restart
- Workers automatically restart on failure (max 3 attempts)
- 5-second delay between restart attempts
- Failed workers are removed after max restarts

### Queue Monitoring
```bash
# Check queue depths
npm run workers queues

# Output shows waiting, active, completed, and failed jobs
clippy-speaker-analysis:
  Waiting: 0
  Active: 1  
  Completed: 45
  Failed: 2
```

## Adding New Worker Types

### 1. Create Worker Script
```typescript
// src/workers/my-worker.ts
import { Worker } from 'bullmq';

class MyWorker {
  private worker: Worker;
  
  constructor() {
    this.worker = new Worker('my-queue', this.processJob.bind(this), {
      connection: redis,
      concurrency: 1
    });
  }
  
  private async processJob(job: any) {
    // Process the job
    return result;
  }
}
```

### 2. Update CLI Configuration
```typescript
// src/scripts/worker-cli.ts
function getDefaultScript(queue: string, type: string): string {
  if (type === 'typescript') {
    switch (queue) {
      case 'my-queue':
        return 'workers/my-worker.js';
      // ...
    }
  }
}
```

### 3. Add to Docker
```yaml
# docker-compose.yml
my-workers:
  build:
    context: ./packages/backend
  command: npm run workers start --my-workers 2
```

## Troubleshooting

### Worker Won't Start
1. Check Python virtual environment is activated
2. Verify all dependencies are installed
3. Check Redis connection
4. Review worker logs

### High Memory Usage
1. Reduce worker concurrency
2. Scale down number of workers
3. Monitor model loading (PyAnnote/SpeechBrain cache models)

### Jobs Stuck in Queue  
1. Check worker status: `npm run workers status`
2. Check queue statistics: `npm run workers queues`
3. Restart workers: `npm run workers stop && npm run workers start`

### Python Import Errors
```bash
cd python
source .venv/bin/activate
python -c "import torch, librosa, pyannote.audio, speechbrain"
```

## Performance Tips

1. **Python Workers**: Set `PYTHONPATH=.` for proper imports
2. **Model Caching**: Mount `/tmp` volume for model cache persistence  
3. **Concurrency**: Audio extraction can handle concurrency=2, AI analysis should use concurrency=1
4. **Memory**: Each Python worker uses ~2-4GB RAM for AI models
5. **Storage**: Mount shared storage for audio files between workers

## API Integration

Workers are automatically integrated with the existing API:

```typescript
// Speaker analysis automatically uses Python workers
POST /api/media/:id/analyze
{
  "types": ["speakers"],
  "options": {
    "provider": "pyannote",
    "maxSpeakers": 5
  }
}

// Transcription automatically uses TypeScript workers  
POST /api/media/:id/transcribe
{
  "language": "en",
  "provider": "whisper"
}
```

The job queue service automatically routes jobs to appropriate worker types based on the queue name and analysis type.