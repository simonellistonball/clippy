#!/usr/bin/env python3
"""
Simple Redis-based Speaker Analysis Worker
Compatible with the TypeScript job queue system without BullMQ dependencies
"""

import os
import sys
import json
import asyncio
import traceback
import time
from pathlib import Path
from typing import Dict, Any, List, Optional
from datetime import datetime

import redis
import numpy as np
from dotenv import load_dotenv

# Audio processing
try:
    import librosa
    import soundfile as sf
    LIBROSA_AVAILABLE = True
except ImportError:
    LIBROSA_AVAILABLE = False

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
    import torch
    import torchaudio
    from sklearn.cluster import AgglomerativeClustering
    SPEECHBRAIN_AVAILABLE = True
except ImportError:
    print("Warning: SpeechBrain not available. Install with: pip install speechbrain")
    SPEECHBRAIN_AVAILABLE = False


class RedisSpeakerWorker:
    """Simple Redis-based worker for speaker analysis tasks"""
    
    def __init__(self, redis_host: str = "localhost", redis_port: int = 6379):
        """Initialize the worker with Redis connection"""
        self.redis_client = redis.Redis(
            host=redis_host,
            port=redis_port,
            db=0,
            decode_responses=True
        )
        
        # Job queue names
        self.input_queue = "speaker-analysis:jobs"
        self.result_prefix = "speaker-analysis:result:"
        self.status_prefix = "speaker-analysis:status:"
        
        # Initialize models lazily
        self._pyannote_pipeline = None
        self._speechbrain_vad = None
        self._speechbrain_speaker = None
        
    def set_job_status(self, job_id: str, status: str, progress: int = 0, error: str = None):
        """Update job status in Redis"""
        status_key = f"{self.status_prefix}{job_id}"
        status_data = {
            "status": status,
            "progress": progress,
            "timestamp": datetime.now().isoformat()
        }
        if error:
            status_data["error"] = error
            
        self.redis_client.hset(status_key, mapping=status_data)
        self.redis_client.expire(status_key, 3600)  # Expire after 1 hour
    
    def set_job_result(self, job_id: str, result: Dict[str, Any]):
        """Store job result in Redis"""
        result_key = f"{self.result_prefix}{job_id}"
        self.redis_client.set(result_key, json.dumps(result))
        self.redis_client.expire(result_key, 3600)  # Expire after 1 hour
    
    async def analyze_pyannote(self, audio_path: str, metadata: Dict[str, Any], options: Dict[str, Any]) -> Dict[str, Any]:
        """Analyze speakers using PyAnnote.audio"""
        if not PYANNOTE_AVAILABLE:
            raise RuntimeError("PyAnnote.audio not available")
            
        try:
            # Load pipeline lazily
            if self._pyannote_pipeline is None:
                self._pyannote_pipeline = Pipeline.from_pretrained(
                    "pyannote/speaker-diarization-3.1",
                    use_auth_token=os.getenv("HUGGINGFACE_TOKEN")
                )
            
            min_duration = options.get('minSpeakerDuration', 2.0)
            max_speakers = options.get('maxSpeakers', 10)
            
            # Apply diarization
            diarization = self._pyannote_pipeline(audio_path, num_speakers=max_speakers)
            
            # Get audio duration
            y, sr = librosa.load(audio_path)
            duration = librosa.duration(y=y, sr=sr)
            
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
    
    async def analyze_speechbrain(self, audio_path: str, metadata: Dict[str, Any], options: Dict[str, Any]) -> Dict[str, Any]:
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
        job_id = job_data.get('jobId', 'unknown')
        
        try:
            audio_path = job_data.get('audioPath')
            provider = job_data.get('provider', 'mock')
            options = job_data.get('options', {})
            metadata = job_data.get('metadata', {})
            
            if not audio_path or not os.path.exists(audio_path):
                raise ValueError(f"Audio file not found: {audio_path}")
            
            print(f"Processing speaker analysis job {job_id} with {provider} for: {audio_path}")
            self.set_job_status(job_id, "processing", 10)
            
            if provider == 'pyannote':
                result = await self.analyze_pyannote(audio_path, metadata, options)
            elif provider == 'speechbrain':
                result = await self.analyze_speechbrain(audio_path, metadata, options)
            else:
                # Mock provider for testing
                await asyncio.sleep(1)  # Simulate processing time
                result = {
                    "speakers": [],
                    "segments": [],
                    "totalDuration": 10.0,
                    "dominantSpeaker": "",
                    "speakerChangeFrequency": 0,
                    "timeline": [],
                    "provider": "mock"
                }
            
            self.set_job_status(job_id, "completed", 100)
            return {
                "status": "success",
                "result": result
            }
            
        except Exception as e:
            print(f"Job processing error: {e}")
            traceback.print_exc()
            error_msg = str(e)
            self.set_job_status(job_id, "failed", 0, error_msg)
            return {
                "status": "error",
                "error": error_msg,
                "traceback": traceback.format_exc()
            }
    
    async def listen_for_jobs(self):
        """Listen for jobs from Redis queue"""
        print("Listening for speaker analysis jobs...")
        
        while True:
            try:
                # Block and wait for a job (with timeout)
                job_data = self.redis_client.brpop(self.input_queue, timeout=5)
                
                if job_data is None:
                    continue
                    
                _, job_json = job_data
                job = json.loads(job_json)
                
                print(f"Received job: {job.get('jobId', 'unknown')}")
                
                # Process the job
                result = await self.process_job(job)
                
                # Store result
                job_id = job.get('jobId', 'unknown')
                self.set_job_result(job_id, result)
                
                print(f"Job {job_id} completed with status: {result['status']}")
                
            except KeyboardInterrupt:
                print("\nShutting down worker...")
                break
            except Exception as e:
                print(f"Error processing job: {e}")
                traceback.print_exc()
                continue
    
    async def start_worker(self):
        """Start the worker"""
        print("Starting Redis Speaker Analysis Worker...")
        
        # Test Redis connection
        try:
            self.redis_client.ping()
            print("✓ Connected to Redis")
        except Exception as e:
            print(f"✗ Failed to connect to Redis: {e}")
            return
        
        # Check dependencies
        if PYANNOTE_AVAILABLE:
            print("✓ PyAnnote.audio available")
        else:
            print("✗ PyAnnote.audio not available")
            
        if SPEECHBRAIN_AVAILABLE:
            print("✓ SpeechBrain available")
        else:
            print("✗ SpeechBrain not available")
        
        # Start listening for jobs
        await self.listen_for_jobs()


def main():
    """Main entry point"""
    # Load environment variables
    load_dotenv()
    
    # Parse arguments
    import argparse
    parser = argparse.ArgumentParser(description="Redis Speaker Analysis Worker")
    parser.add_argument("--redis-host", default="localhost", help="Redis host")
    parser.add_argument("--redis-port", type=int, default=6379, help="Redis port")
    
    args = parser.parse_args()
    
    # Create and start worker
    worker = RedisSpeakerWorker(
        redis_host=args.redis_host,
        redis_port=args.redis_port
    )
    
    # Run worker
    asyncio.run(worker.start_worker())


if __name__ == "__main__":
    main()