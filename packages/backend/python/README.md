# Clippy Python Workers

This directory contains Python-based BullMQ workers for CPU-intensive AI analysis tasks like speaker diarization.

## Features

- **Speaker Analysis**: PyAnnote.audio and SpeechBrain integration for speaker identification and diarization
- **BullMQ Integration**: Seamless job processing with the TypeScript backend
- **Scalable Architecture**: Independent Python processes that can be scaled horizontally
- **Model Caching**: Efficient model loading and caching for better performance

## Setup

### Option 1: Local Setup

1. **Install Python 3.8+**
2. **Run setup script**:
   ```bash
   cd packages/backend/python
   python setup.py
   ```

3. **Activate virtual environment**:
   ```bash
   source venv/bin/activate  # Linux/Mac
   # or
   venv\Scripts\activate.bat  # Windows
   ```

4. **Set environment variables** (create `.env` file):
   ```env
   REDIS_HOST=localhost
   REDIS_PORT=6379
   HUGGINGFACE_TOKEN=your_token_here  # Required for PyAnnote
   ```

5. **Start the worker**:
   ```bash
   python workers/speaker_analysis_worker.py
   ```

### Option 2: Docker Setup

1. **Build and start with docker-compose**:
   ```bash
   # From project root
   docker-compose up python-workers
   ```

2. **Set environment variables** in `.env`:
   ```env
   HUGGINGFACE_TOKEN=your_token_here
   ```

## Supported Providers

### Mock Provider
- **Purpose**: Testing and development
- **Speed**: Fast
- **Accuracy**: Simulated results
- **Requirements**: None

### PyAnnote.audio
- **Purpose**: Production speaker diarization
- **Speed**: Moderate (GPU recommended)
- **Accuracy**: High
- **Requirements**: 
  - HuggingFace token for model access
  - Accepts license agreement for PyAnnote models
  - GPU recommended but not required

### SpeechBrain
- **Purpose**: Alternative production solution
- **Speed**: Moderate to fast
- **Accuracy**: High
- **Requirements**: 
  - CPU/GPU support
  - Automatic model downloading

## Job Processing

The Python workers process jobs from the `clippy-speaker-analysis` BullMQ queue with the following data structure:

```python
{
    "audioPath": "/path/to/audio.wav",
    "provider": "pyannote",  # or "speechbrain"
    "options": {
        "minSpeakerDuration": 2.0,
        "maxSpeakers": 10,
        "confidenceThreshold": 0.7
    },
    "mediaId": "uuid",
    "jobId": "uuid"
}
```

## Output Format

Workers return standardized results:

```python
{
    "speakers": [
        {
            "id": "speaker_0",
            "label": "Speaker 1",
            "totalDuration": 45.2,
            "segmentCount": 8,
            "averageConfidence": 0.87,
            "characteristics": {
                "pitch": "medium",
                "pace": "fast",
                "energy": "high"
            }
        }
    ],
    "segments": [
        {
            "id": 0,
            "speakerId": "speaker_0",
            "speakerLabel": "Speaker 1",
            "start": 0.0,
            "end": 15.2,
            "duration": 15.2,
            "confidence": 0.87
        }
    ],
    "totalDuration": 120.5,
    "dominantSpeaker": "speaker_0",
    "speakerChangeFrequency": 2.1,
    "timeline": [...],
    "provider": "pyannote"
}
```

## Performance Considerations

- **Model Loading**: Models are loaded lazily and cached
- **Memory Usage**: Each worker loads models into memory
- **Concurrency**: Set to 1 by default due to model memory requirements
- **GPU Support**: Automatic GPU acceleration when available

## Monitoring

Workers emit the following events:
- `completed`: Job finished successfully
- `failed`: Job failed with error
- `error`: Worker error

Logs are written to stdout and can be captured by Docker or systemd.

## Scaling

To scale Python workers:

1. **Multiple Containers**:
   ```bash
   docker-compose up --scale python-workers=3
   ```

2. **Multiple Processes**:
   ```bash
   # Terminal 1
   python workers/speaker_analysis_worker.py --redis-host localhost

   # Terminal 2  
   python workers/speaker_analysis_worker.py --redis-host localhost
   ```

## Dependencies

Core dependencies:
- `bullmq-python`: BullMQ job processing
- `redis`: Redis connectivity
- `torch`/`torchaudio`: PyTorch for neural networks
- `librosa`: Audio processing
- `numpy`/`scipy`: Numerical computing
- `scikit-learn`: Machine learning utilities

AI Models:
- `pyannote.audio`: Speaker diarization pipeline
- `speechbrain`: Speech and audio processing toolkit

## Troubleshooting

### Common Issues

1. **Model Download Failures**:
   - Check internet connection
   - Verify HuggingFace token for PyAnnote
   - Ensure sufficient disk space

2. **Memory Issues**:
   - Reduce concurrency to 1
   - Use smaller models if available
   - Monitor system memory usage

3. **Redis Connection**:
   - Verify Redis is running
   - Check connection parameters
   - Ensure network connectivity

4. **Audio Processing Errors**:
   - Verify audio file exists and is readable
   - Check audio format compatibility
   - Ensure FFmpeg is installed

### Debugging

Enable debug logging:
```bash
export PYTHONPATH=/app
export LOG_LEVEL=DEBUG
python workers/speaker_analysis_worker.py
```

Check worker status in Redis:
```bash
redis-cli LLEN clippy-speaker-analysis
redis-cli LRANGE clippy-speaker-analysis:active 0 -1
```