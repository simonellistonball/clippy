#!/usr/bin/env python3
"""
Tests for the speaker analysis Python worker
These tests use real pyannote and speechbrain libraries with actual audio files
"""

import pytest
import asyncio
import os
import sys
from pathlib import Path
from typing import Dict, Any

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

import numpy as np

# Import the worker
from workers.speaker_analysis_worker import SpeakerAnalysisWorker

# Test audio file paths
TEST_AUDIO_DIR = Path(__file__).parent / "test_audio"
JFK_AUDIO = str(TEST_AUDIO_DIR / "jfk.wav")
SAMPLE_AUDIO = str(TEST_AUDIO_DIR / "sample.wav")

@pytest.fixture
def worker():
    """Create a worker instance for testing"""
    return SpeakerAnalysisWorker(redis_host="localhost", redis_port=6379)

@pytest.fixture
def real_audio_file():
    """Use real JFK audio file for testing"""
    if os.path.exists(JFK_AUDIO):
        return JFK_AUDIO
    elif os.path.exists(SAMPLE_AUDIO):
        return SAMPLE_AUDIO
    else:
        pytest.skip("No test audio files available")

@pytest.fixture
def multi_speaker_audio():
    """Use pyannote sample audio which typically has multiple speakers"""
    if os.path.exists(SAMPLE_AUDIO):
        return SAMPLE_AUDIO
    elif os.path.exists(JFK_AUDIO):
        return JFK_AUDIO
    else:
        pytest.skip("No test audio files available")

class TestSpeakerAnalysisWorker:
    """Test cases for the speaker analysis worker with real libraries"""
    
    def test_worker_initialization(self, worker):
        """Test worker initializes correctly"""
        assert worker.redis_opts["host"] == "localhost"
        assert worker.redis_opts["port"] == 6379
        assert worker._pyannote_pipeline is None
        assert worker._speechbrain_vad is None
        assert worker._speechbrain_speaker is None

    @pytest.mark.asyncio
    async def test_process_job_missing_audio_path(self, worker):
        """Test job processing fails with missing audio path"""
        job_data = {
            "provider": "pyannote",
            "options": {}
        }
        
        result = await worker.process_job(job_data)
        
        assert result["status"] == "error"
        assert "Audio file not found" in result["error"]

    @pytest.mark.asyncio
    async def test_process_job_invalid_provider(self, worker, real_audio_file):
        """Test job processing fails with invalid provider"""
        job_data = {
            "audioPath": real_audio_file,
            "provider": "invalid_provider",
            "options": {}
        }
        
        result = await worker.process_job(job_data)
        
        assert result["status"] == "error"
        assert "Unsupported provider" in result["error"]

    @pytest.mark.asyncio
    async def test_process_job_nonexistent_audio(self, worker):
        """Test job processing fails with non-existent audio file"""
        job_data = {
            "audioPath": "/non/existent/file.wav",
            "provider": "pyannote",
            "options": {}
        }
        
        result = await worker.process_job(job_data)
        
        assert result["status"] == "error"
        assert "Audio file not found" in result["error"]

    @pytest.mark.asyncio
    @pytest.mark.skipif(not hasattr(SpeakerAnalysisWorker, 'analyze_pyannote'), 
                       reason="PyAnnote not available")
    async def test_analyze_pyannote_real_audio(self, worker, real_audio_file):
        """Test PyAnnote analysis with real audio file"""
        try:
            from workers.speaker_analysis_worker import PYANNOTE_AVAILABLE
            if not PYANNOTE_AVAILABLE:
                pytest.skip("PyAnnote library not available")
            
            options = {
                "minSpeakerDuration": 0.5,  # Lower threshold for short test audio
                "maxSpeakers": 5
            }
            
            result = await worker.analyze_pyannote(real_audio_file, options)
            
            # Validate result structure
            assert result["provider"] == "pyannote"
            assert "speakers" in result
            assert "segments" in result
            assert "totalDuration" in result
            assert "dominantSpeaker" in result
            assert "speakerChangeFrequency" in result
            assert "timeline" in result
            
            # Validate types
            assert isinstance(result["speakers"], list)
            assert isinstance(result["segments"], list)
            assert isinstance(result["totalDuration"], (int, float))
            assert result["totalDuration"] > 0
            
            # If speakers are found, validate their structure
            if result["speakers"]:
                speaker = result["speakers"][0]
                assert "id" in speaker
                assert "label" in speaker
                assert "totalDuration" in speaker
                assert "segmentCount" in speaker
                assert "averageConfidence" in speaker
                assert "characteristics" in speaker
                
                # Validate segments
                if result["segments"]:
                    segment = result["segments"][0]
                    assert "id" in segment
                    assert "speakerId" in segment
                    assert "speakerLabel" in segment
                    assert "start" in segment
                    assert "end" in segment
                    assert "duration" in segment
                    assert "confidence" in segment
                    assert segment["start"] >= 0
                    assert segment["end"] > segment["start"]
                    assert segment["duration"] > 0
                    
            print(f"PyAnnote analysis completed: {len(result['speakers'])} speakers found")
            
        except Exception as e:
            if "HuggingFace" in str(e) or "token" in str(e).lower():
                pytest.skip(f"PyAnnote requires HuggingFace token: {e}")
            else:
                raise

    @pytest.mark.asyncio
    @pytest.mark.skipif(not hasattr(SpeakerAnalysisWorker, 'analyze_speechbrain'), 
                       reason="SpeechBrain not available")
    async def test_analyze_speechbrain_real_audio(self, worker, real_audio_file):
        """Test SpeechBrain analysis with real audio file"""
        try:
            from workers.speaker_analysis_worker import SPEECHBRAIN_AVAILABLE
            if not SPEECHBRAIN_AVAILABLE:
                pytest.skip("SpeechBrain library not available")
            
            options = {
                "minSpeakerDuration": 0.5,  # Lower threshold for short test audio
                "maxSpeakers": 3,
                "confidenceThreshold": 0.5
            }
            
            result = await worker.analyze_speechbrain(real_audio_file, options)
            
            # Validate result structure
            assert result["provider"] == "speechbrain"
            assert "speakers" in result
            assert "segments" in result
            assert "totalDuration" in result
            assert "dominantSpeaker" in result
            assert "speakerChangeFrequency" in result
            assert "timeline" in result
            
            # Validate types
            assert isinstance(result["speakers"], list)
            assert isinstance(result["segments"], list)
            assert isinstance(result["totalDuration"], (int, float))
            assert result["totalDuration"] > 0
            
            # If speakers are found, validate their structure
            if result["speakers"]:
                speaker = result["speakers"][0]
                assert "id" in speaker
                assert "label" in speaker
                assert "totalDuration" in speaker
                assert "segmentCount" in speaker
                assert "averageConfidence" in speaker
                
                # Validate segments
                if result["segments"]:
                    segment = result["segments"][0]
                    assert "id" in segment
                    assert "speakerId" in segment
                    assert "speakerLabel" in segment
                    assert "start" in segment
                    assert "end" in segment
                    assert "duration" in segment
                    assert "confidence" in segment
                    assert 0 <= segment["confidence"] <= 1
                    assert segment["start"] >= 0
                    assert segment["end"] > segment["start"]
                    assert segment["duration"] > 0
                    
            print(f"SpeechBrain analysis completed: {len(result['speakers'])} speakers found")
            
        except Exception as e:
            if "download" in str(e).lower() or "model" in str(e).lower():
                pytest.skip(f"SpeechBrain model download required: {e}")
            else:
                raise

    @pytest.mark.asyncio
    async def test_process_job_pyannote_success(self, worker, real_audio_file):
        """Test successful job processing with PyAnnote"""
        try:
            from workers.speaker_analysis_worker import PYANNOTE_AVAILABLE
            if not PYANNOTE_AVAILABLE:
                pytest.skip("PyAnnote library not available")
                
            job_data = {
                "audioPath": real_audio_file,
                "provider": "pyannote",
                "options": {
                    "minSpeakerDuration": 0.5,
                    "maxSpeakers": 5
                },
                "mediaId": "test-media-123"
            }
            
            result = await worker.process_job(job_data)
            
            if result["status"] == "error" and ("HuggingFace" in result["error"] or "token" in result["error"].lower()):
                pytest.skip(f"PyAnnote requires HuggingFace token: {result['error']}")
            
            assert result["status"] == "success"
            assert "result" in result
            
            analysis_result = result["result"]
            assert analysis_result["provider"] == "pyannote"
            assert isinstance(analysis_result["speakers"], list)
            assert isinstance(analysis_result["segments"], list)
            assert analysis_result["totalDuration"] > 0
            
            print(f"Job processed successfully with PyAnnote: {len(analysis_result['speakers'])} speakers")
            
        except Exception as e:
            if "HuggingFace" in str(e) or "token" in str(e).lower():
                pytest.skip(f"PyAnnote requires HuggingFace token: {e}")
            else:
                raise

    @pytest.mark.asyncio 
    async def test_process_job_speechbrain_success(self, worker, real_audio_file):
        """Test successful job processing with SpeechBrain"""
        try:
            from workers.speaker_analysis_worker import SPEECHBRAIN_AVAILABLE
            if not SPEECHBRAIN_AVAILABLE:
                pytest.skip("SpeechBrain library not available")
                
            job_data = {
                "audioPath": real_audio_file,
                "provider": "speechbrain",
                "options": {
                    "minSpeakerDuration": 0.5,
                    "maxSpeakers": 3,
                    "confidenceThreshold": 0.5
                },
                "mediaId": "test-media-456"
            }
            
            result = await worker.process_job(job_data)
            
            if result["status"] == "error" and ("download" in result["error"].lower() or "model" in result["error"].lower()):
                pytest.skip(f"SpeechBrain model download required: {result['error']}")
            
            assert result["status"] == "success"
            assert "result" in result
            
            analysis_result = result["result"]
            assert analysis_result["provider"] == "speechbrain"
            assert isinstance(analysis_result["speakers"], list)
            assert isinstance(analysis_result["segments"], list)
            assert analysis_result["totalDuration"] > 0
            
            print(f"Job processed successfully with SpeechBrain: {len(analysis_result['speakers'])} speakers")
            
        except Exception as e:
            if "download" in str(e).lower() or "model" in str(e).lower():
                pytest.skip(f"SpeechBrain model download required: {e}")
            else:
                raise

    @pytest.mark.asyncio
    async def test_different_audio_options(self, worker, real_audio_file):
        """Test analysis with different option parameters"""
        try:
            from workers.speaker_analysis_worker import PYANNOTE_AVAILABLE
            if not PYANNOTE_AVAILABLE:
                pytest.skip("PyAnnote library not available")
                
            # Test with restrictive options
            restrictive_options = {
                "minSpeakerDuration": 5.0,  # High threshold
                "maxSpeakers": 1
            }
            
            result = await worker.analyze_pyannote(real_audio_file, restrictive_options)
            
            if "error" in str(result).lower() and "token" in str(result).lower():
                pytest.skip("PyAnnote requires HuggingFace token")
                
            assert result["provider"] == "pyannote"
            # With high threshold, might find fewer or no speakers
            assert isinstance(result["speakers"], list)
            assert len(result["speakers"]) <= 1
            
            # Test with permissive options
            permissive_options = {
                "minSpeakerDuration": 0.1,  # Low threshold
                "maxSpeakers": 10
            }
            
            result2 = await worker.analyze_pyannote(real_audio_file, permissive_options)
            assert result2["provider"] == "pyannote"
            assert isinstance(result2["speakers"], list)
            
            print(f"Restrictive options: {len(result['speakers'])} speakers")
            print(f"Permissive options: {len(result2['speakers'])} speakers")
            
        except Exception as e:
            if "HuggingFace" in str(e) or "token" in str(e).lower():
                pytest.skip(f"PyAnnote requires HuggingFace token: {e}")
            else:
                raise

    def test_redis_connection_options(self):
        """Test Redis connection options are set correctly"""
        worker = SpeakerAnalysisWorker(redis_host="custom-host", redis_port=1234)
        
        assert worker.redis_opts["host"] == "custom-host"
        assert worker.redis_opts["port"] == 1234
        assert worker.redis_opts["db"] == 0

@pytest.mark.integration
class TestEndToEndFlow:
    """End-to-end integration tests with real libraries"""
    
    @pytest.mark.asyncio
    async def test_full_pipeline_pyannote(self, worker, multi_speaker_audio):
        """Test complete pipeline with PyAnnote on multi-speaker audio"""
        try:
            from workers.speaker_analysis_worker import PYANNOTE_AVAILABLE
            if not PYANNOTE_AVAILABLE:
                pytest.skip("PyAnnote library not available")
                
            job_data = {
                "audioPath": multi_speaker_audio,
                "provider": "pyannote",
                "options": {
                    "minSpeakerDuration": 0.3,
                    "maxSpeakers": 5
                },
                "mediaId": "integration-test-pyannote"
            }
            
            result = await worker.process_job(job_data)
            
            if result["status"] == "error" and ("HuggingFace" in result["error"] or "token" in result["error"].lower()):
                pytest.skip(f"PyAnnote requires HuggingFace token: {result['error']}")
            
            assert result["status"] == "success"
            analysis_result = result["result"]
            
            # Comprehensive validation
            assert analysis_result["provider"] == "pyannote"
            assert analysis_result["totalDuration"] > 0
            
            # Validate consistency between speakers and segments
            if analysis_result["speakers"]:
                speaker_ids = {speaker["id"] for speaker in analysis_result["speakers"]}
                for segment in analysis_result["segments"]:
                    assert segment["speakerId"] in speaker_ids
                    assert segment["start"] < segment["end"]
                    assert segment["duration"] == pytest.approx(segment["end"] - segment["start"], abs=0.01)
            
            # Validate timeline consistency
            for timeline_entry in analysis_result["timeline"]:
                assert "timestamp" in timeline_entry
                assert "speakerId" in timeline_entry
                assert "speakerLabel" in timeline_entry
                assert "duration" in timeline_entry
                
            print(f"Full pipeline test completed with {len(analysis_result['speakers'])} speakers")
            
        except Exception as e:
            if "HuggingFace" in str(e) or "token" in str(e).lower():
                pytest.skip(f"PyAnnote requires HuggingFace token: {e}")
            else:
                raise

    @pytest.mark.asyncio
    async def test_full_pipeline_speechbrain(self, worker, multi_speaker_audio):
        """Test complete pipeline with SpeechBrain on multi-speaker audio"""
        try:
            from workers.speaker_analysis_worker import SPEECHBRAIN_AVAILABLE
            if not SPEECHBRAIN_AVAILABLE:
                pytest.skip("SpeechBrain library not available")
                
            job_data = {
                "audioPath": multi_speaker_audio,
                "provider": "speechbrain",
                "options": {
                    "minSpeakerDuration": 0.3,
                    "maxSpeakers": 3,
                    "confidenceThreshold": 0.4
                },
                "mediaId": "integration-test-speechbrain"
            }
            
            result = await worker.process_job(job_data)
            
            if result["status"] == "error" and ("download" in result["error"].lower() or "model" in result["error"].lower()):
                pytest.skip(f"SpeechBrain model download required: {result['error']}")
            
            assert result["status"] == "success"
            analysis_result = result["result"]
            
            # Comprehensive validation
            assert analysis_result["provider"] == "speechbrain"
            assert analysis_result["totalDuration"] > 0
            
            # Validate confidence scores
            for speaker in analysis_result["speakers"]:
                assert 0 <= speaker["averageConfidence"] <= 1
                
            for segment in analysis_result["segments"]:
                assert 0 <= segment["confidence"] <= 1
            
            # Validate consistency
            if analysis_result["speakers"]:
                speaker_ids = {speaker["id"] for speaker in analysis_result["speakers"]}
                for segment in analysis_result["segments"]:
                    assert segment["speakerId"] in speaker_ids
                    
            print(f"Full SpeechBrain pipeline test completed with {len(analysis_result['speakers'])} speakers")
            
        except Exception as e:
            if "download" in str(e).lower() or "model" in str(e).lower():
                pytest.skip(f"SpeechBrain model download required: {e}")
            else:
                raise

if __name__ == "__main__":
    pytest.main([__file__, "-v", "-s"])