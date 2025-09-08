#!/usr/bin/env python3
"""
BullMQ Python Worker for Speaker Analysis
Handles both PyAnnote and SpeechBrain speaker diarization
"""

import sys
import os
import json
import traceback
import asyncio
from typing import Dict, Any, List, Optional
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

# Load environment variables
try:
    from dotenv import load_dotenv
    # Try different locations for .env file
    env_paths = [
        '.env',
        '../.env', 
        '../../.env',
        '../../../.env',
        '/Users/simon.elliston.ball/clippy/.env'
    ]
    for env_path in env_paths:
        if Path(env_path).exists():
            load_dotenv(env_path)
            break
except ImportError:
    pass  # dotenv is optional

try:
    import torch
    import torchaudio
    import librosa
    import numpy as np
    from scipy.signal import find_peaks
    from sklearn.cluster import AgglomerativeClustering
    
    # PyAnnote imports (optional)
    try:
        from pyannote.audio import Pipeline
        from pyannote.core import Annotation
        PYANNOTE_AVAILABLE = True
    except ImportError:
        print("Warning: PyAnnote not available. Install with: pip install pyannote.audio")
        PYANNOTE_AVAILABLE = False
    
    # SpeechBrain imports (optional)
    try:
        from speechbrain.inference import SpeakerRecognition, VAD
        SPEECHBRAIN_AVAILABLE = True
    except ImportError:
        print("Warning: SpeechBrain not available. Install with: pip install speechbrain")
        SPEECHBRAIN_AVAILABLE = False
    
    # BullMQ Python worker
    from bullmq import Worker, Queue
    import redis
    
    DEPENDENCIES_AVAILABLE = True
except ImportError as e:
    print(f"Missing dependencies: {e}")
    print("Install with: pip install -r requirements.txt")
    DEPENDENCIES_AVAILABLE = False
    sys.exit(1)


class SpeakerAnalysisWorker:
    """BullMQ Python worker for speaker analysis tasks"""
    
    def __init__(self, redis_host: str = "localhost", redis_port: int = 6379):
        """Initialize the worker with Redis connection"""
        self.redis_opts = {
            "host": redis_host,
            "port": redis_port,
            "db": 0,
        }
        
        # Initialize models lazily
        self._pyannote_pipeline = None
        self._speechbrain_vad = None
        self._speechbrain_speaker = None
        
    async def analyze_pyannote(self, audio_path: str, options: Dict[str, Any]) -> Dict[str, Any]:
        """Analyze speakers using PyAnnote.audio"""
        if not PYANNOTE_AVAILABLE:
            raise RuntimeError("PyAnnote.audio not available")
            
        try:
            # Load pipeline lazily
            if self._pyannote_pipeline is None:
                token = os.getenv("HUGGINGFACE_TOKEN")
                print(f"Loading PyAnnote pipeline with token: {token[:10] if token else None}...")
                
                self._pyannote_pipeline = Pipeline.from_pretrained(
                    "pyannote/speaker-diarization-3.1",
                    use_auth_token=token
                )
                print("Pipeline loaded successfully!")
                
            if self._pyannote_pipeline is None:
                raise RuntimeError("Failed to load PyAnnote pipeline")
            
            min_duration = options.get('minSpeakerDuration', 2.0)
            max_speakers = options.get('maxSpeakers', 10)
            
            # Apply diarization
            diarization = self._pyannote_pipeline(audio_path, num_speakers=max_speakers)
            
            # Get audio duration
            y, sr = librosa.load(audio_path)
            duration = librosa.get_duration(y=y, sr=sr)
            
            # Process results
            speakers = {}
            segments = []
            timeline = []
            segment_id = 0
            
            for turn, _, speaker_label in diarization.itertracks(yield_label=True):
                if turn.duration < min_duration:
                    continue
                    
                speaker_id = f"speaker_{speaker_label}"
                display_label = f"Speaker {speaker_label}"
                
                # Initialize speaker
                if speaker_id not in speakers:
                    speakers[speaker_id] = {
                        "id": speaker_id,
                        "label": display_label,
                        "totalDuration": 0,
                        "segmentCount": 0,
                        "averageConfidence": 0.85,
                        "characteristics": {
                            "pitch": "medium",
                            "pace": "medium", 
                            "energy": "medium"
                        }
                    }
                
                # Add segment
                segment = {
                    "id": segment_id,
                    "speakerId": speaker_id,
                    "speakerLabel": display_label,
                    "start": turn.start,
                    "end": turn.end,
                    "duration": turn.duration,
                    "confidence": 0.85
                }
                
                segments.append(segment)
                timeline.append({
                    "timestamp": turn.start,
                    "speakerId": speaker_id,
                    "speakerLabel": display_label,
                    "duration": turn.duration
                })
                
                # Update speaker stats
                speakers[speaker_id]["totalDuration"] += turn.duration
                speakers[speaker_id]["segmentCount"] += 1
                segment_id += 1
            
            # Find dominant speaker
            dominant_speaker = ""
            if speakers:
                dominant_speaker = max(speakers.keys(), 
                                     key=lambda x: speakers[x]["totalDuration"])
            
            # Calculate speaker change frequency
            speaker_changes = sum(1 for i in range(1, len(segments)) 
                                if segments[i]["speakerId"] != segments[i-1]["speakerId"])
            change_frequency = (speaker_changes / duration) * 60 if duration > 0 else 0
            
            return {
                "speakers": list(speakers.values()),
                "segments": segments,
                "totalDuration": duration,
                "dominantSpeaker": dominant_speaker,
                "speakerChangeFrequency": change_frequency,
                "timeline": timeline,
                "provider": "pyannote"
            }
            
        except Exception as e:
            print(f"PyAnnote analysis error: {e}")
            traceback.print_exc()
            raise
    
    async def analyze_speechbrain(self, audio_path: str, options: Dict[str, Any]) -> Dict[str, Any]:
        """Analyze speakers using SpeechBrain"""
        if not SPEECHBRAIN_AVAILABLE:
            raise RuntimeError("SpeechBrain not available")
            
        try:
            # Load models lazily
            if self._speechbrain_vad is None:
                self._speechbrain_vad = VAD.from_hparams(
                    source="speechbrain/vad-crdnn-libriparty",
                    savedir="tmp/vad"
                )
            
            if self._speechbrain_speaker is None:
                self._speechbrain_speaker = SpeakerRecognition.from_hparams(
                    source="speechbrain/spkrec-ecapa-voxceleb",
                    savedir="tmp/speaker"
                )
            
            min_duration = options.get('minSpeakerDuration', 2.0)
            max_speakers = options.get('maxSpeakers', 10)
            confidence_threshold = options.get('confidenceThreshold', 0.7)
            
            # Load audio
            signal, fs = torchaudio.load(audio_path)
            
            # Voice Activity Detection
            boundaries = self._speechbrain_vad.get_speech_segments(
                audio_path, 
                large_chunk_size=30, 
                small_chunk_size=10
            )
            
            # Extract speaker embeddings
            embeddings = []
            segments_info = []
            
            for boundary in boundaries:
                start_sample = int(boundary[0] * fs)
                end_sample = int(boundary[1] * fs)
                segment_duration = boundary[1] - boundary[0]
                
                if segment_duration < min_duration:
                    continue
                    
                segment = signal[:, start_sample:end_sample]
                
                # Get speaker embedding
                embedding = self._speechbrain_speaker.encode_batch(segment)
                embeddings.append(embedding.squeeze().numpy())
                
                segments_info.append({
                    'start': boundary[0],
                    'end': boundary[1],
                    'duration': segment_duration
                })
            
            if not embeddings:
                return {
                    "speakers": [],
                    "segments": [],
                    "totalDuration": 0,
                    "dominantSpeaker": "",
                    "speakerChangeFrequency": 0,
                    "timeline": [],
                    "provider": "speechbrain"
                }
            
            # Cluster embeddings
            embeddings_array = np.array(embeddings)
            
            # Handle single speaker case
            if len(embeddings) == 1:
                speaker_labels = np.array([0])
            else:
                n_clusters = min(max_speakers, len(embeddings))
                clustering = AgglomerativeClustering(
                    n_clusters=n_clusters,
                    linkage='ward'
                )
                speaker_labels = clustering.fit_predict(embeddings_array)
            
            # Get duration
            duration = librosa.get_duration(path=audio_path)
            
            # Build results
            speakers = {}
            segments = []
            timeline = []
            segment_id = 0
            
            for i, (segment_info, speaker_id) in enumerate(zip(segments_info, speaker_labels)):
                speaker_key = f"speaker_{speaker_id}"
                display_label = f"Speaker {speaker_id + 1}"
                
                # Initialize speaker
                if speaker_key not in speakers:
                    speakers[speaker_key] = {
                        "id": speaker_key,
                        "label": display_label,
                        "totalDuration": 0,
                        "segmentCount": 0,
                        "averageConfidence": confidence_threshold,
                        "characteristics": {
                            "pitch": "medium",
                            "pace": "medium",
                            "energy": "medium"
                        }
                    }
                
                # Calculate confidence based on cluster cohesion
                cluster_embeddings = embeddings_array[speaker_labels == speaker_id]
                if len(cluster_embeddings) > 1:
                    similarities = []
                    for j in range(len(cluster_embeddings)):
                        for k in range(j + 1, len(cluster_embeddings)):
                            sim = np.dot(cluster_embeddings[j], cluster_embeddings[k])
                            similarities.append(sim)
                    confidence = np.mean(similarities) if similarities else confidence_threshold
                else:
                    confidence = confidence_threshold
                
                confidence = max(0.0, min(1.0, confidence))
                
                # Add segment
                segment = {
                    "id": segment_id,
                    "speakerId": speaker_key,
                    "speakerLabel": display_label,
                    "start": segment_info['start'],
                    "end": segment_info['end'],
                    "duration": segment_info['duration'],
                    "confidence": confidence
                }
                
                segments.append(segment)
                timeline.append({
                    "timestamp": segment_info['start'],
                    "speakerId": speaker_key,
                    "speakerLabel": display_label,
                    "duration": segment_info['duration']
                })
                
                # Update speaker stats
                speakers[speaker_key]["totalDuration"] += segment_info['duration']
                speakers[speaker_key]["segmentCount"] += 1
                segment_id += 1
            
            # Update average confidence
            for speaker_key in speakers:
                speaker_segments = [s for s in segments if s['speakerId'] == speaker_key]
                if speaker_segments:
                    avg_conf = sum(s['confidence'] for s in speaker_segments) / len(speaker_segments)
                    speakers[speaker_key]['averageConfidence'] = avg_conf
            
            # Find dominant speaker
            dominant_speaker = ""
            if speakers:
                dominant_speaker = max(speakers.keys(), 
                                     key=lambda x: speakers[x]["totalDuration"])
            
            # Calculate speaker change frequency
            speaker_changes = sum(1 for i in range(1, len(segments)) 
                                if segments[i]["speakerId"] != segments[i-1]["speakerId"])
            change_frequency = (speaker_changes / duration) * 60 if duration > 0 else 0
            
            return {
                "speakers": list(speakers.values()),
                "segments": segments,
                "totalDuration": duration,
                "dominantSpeaker": dominant_speaker,
                "speakerChangeFrequency": change_frequency,
                "timeline": timeline,
                "provider": "speechbrain"
            }
            
        except Exception as e:
            print(f"SpeechBrain analysis error: {e}")
            traceback.print_exc()
            raise
    
    async def process_job(self, job_data: Dict[str, Any]) -> Dict[str, Any]:
        """Process a speaker analysis job"""
        try:
            audio_path = job_data.get('audioPath')
            provider = job_data.get('provider', 'mock')
            options = job_data.get('options', {})
            
            if not audio_path or not os.path.exists(audio_path):
                raise ValueError(f"Audio file not found: {audio_path}")
            
            print(f"Processing speaker analysis with {provider} for: {audio_path}")
            
            if provider == 'pyannote':
                result = await self.analyze_pyannote(audio_path, options)
            elif provider == 'speechbrain':
                result = await self.analyze_speechbrain(audio_path, options)
            else:
                raise ValueError(f"Unsupported provider: {provider}")
            
            return {
                "status": "success",
                "result": result
            }
            
        except Exception as e:
            print(f"Job processing error: {e}")
            traceback.print_exc()
            return {
                "status": "error",
                "error": str(e),
                "traceback": traceback.format_exc()
            }
    
    async def start_worker(self):
        """Start the BullMQ worker"""
        print("Starting Speaker Analysis Python Worker...")
        
        # Job processor function
        async def process(job, token):
            print(f"Processing job {job.id}: {job.name}")
            
            # Update progress
            await job.updateProgress(10)
            
            # Process the job
            result = await self.process_job(job.data)
            
            # Update progress
            await job.updateProgress(90)
            
            if result['status'] == 'error':
                raise Exception(result['error'])
            
            await job.updateProgress(100)
            return result['result']
        
        # Create worker
        worker = Worker(
            "clippy-speaker-analysis",
            process,
            {
                "connection": self.redis_opts,
                "concurrency": 1,  # Process one job at a time due to model loading
            }
        )
        
        # Event handlers
        worker.on("completed", lambda job, result: 
                 print(f"Job {job.id} completed successfully"))
        
        worker.on("failed", lambda job, error: 
                 print(f"Job {job.id} failed: {error}"))
        
        worker.on("error", lambda error: 
                 print(f"Worker error: {error}"))
        
        print("Worker started. Waiting for jobs...")
        
        # Keep worker running
        try:
            while True:
                await asyncio.sleep(1)
        except KeyboardInterrupt:
            print("\nShutting down worker...")
            await worker.close()


def main():
    """Main entry point"""
    if not DEPENDENCIES_AVAILABLE:
        print("Dependencies not available. Please install requirements.")
        sys.exit(1)
    
    # Load environment variables
    try:
        from dotenv import load_dotenv
        load_dotenv()
    except ImportError:
        pass  # dotenv is optional
    
    # Parse arguments
    import argparse
    parser = argparse.ArgumentParser(description="Speaker Analysis BullMQ Worker")
    parser.add_argument("--redis-host", default="localhost", help="Redis host")
    parser.add_argument("--redis-port", type=int, default=6379, help="Redis port")
    
    args = parser.parse_args()
    
    # Create and start worker
    worker = SpeakerAnalysisWorker(
        redis_host=args.redis_host,
        redis_port=args.redis_port
    )
    
    # Run worker
    asyncio.run(worker.start_worker())


if __name__ == "__main__":
    main()