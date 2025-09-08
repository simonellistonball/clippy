import { BaseService } from './base.service.js';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';
import { TranscriptionService } from './transcription.service.js';

export interface SpeakerSegment {
  id: number;
  speakerId: string;
  speakerLabel: string;
  start: number;
  end: number;
  duration: number;
  confidence: number;
  text?: string; // If linked to transcription
}

export interface Speaker {
  id: string;
  label: string;
  totalDuration: number;
  segmentCount: number;
  averageConfidence: number;
  characteristics?: {
    pitch?: 'low' | 'medium' | 'high';
    pace?: 'slow' | 'medium' | 'fast';
    energy?: 'low' | 'medium' | 'high';
  };
}

export interface SpeakerAnalysisResult {
  speakers: Speaker[];
  segments: SpeakerSegment[];
  totalDuration: number;
  dominantSpeaker: string;
  speakerChangeFrequency: number; // Changes per minute
  timeline: SpeakerTimelineEntry[];
}

export interface SpeakerTimelineEntry {
  timestamp: number;
  speakerId: string;
  speakerLabel: string;
  duration: number;
  text?: string;
}

export interface SpeakerAnalysisOptions {
  minSpeakerDuration?: number; // Minimum duration to consider as separate speaker
  confidenceThreshold?: number;
  maxSpeakers?: number;
  useTranscription?: boolean; // Link with existing transcription
  provider?: 'mock' | 'pyannote' | 'speechbrain';
}

export class SpeakerAnalysisService extends BaseService {
  private readonly tempDir = process.env.TEMP_DIR || './temp';
  
  constructor(context: any) {
    super(context);
    this.ensureTempDir();
  }
  
  private async ensureTempDir(): Promise<void> {
    try {
      await fs.mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create temp directory:', error);
    }
  }

  /**
   * Main speaker analysis method
   */
  async analyzeSpeakers(mediaId: string, options: SpeakerAnalysisOptions = {}): Promise<SpeakerAnalysisResult> {
    const {
      minSpeakerDuration = 2.0,
      confidenceThreshold = 0.7,
      maxSpeakers = 10,
      useTranscription = true,
      provider = 'mock'
    } = options;

    // Get media file info
    const mediaFile = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });

    if (!mediaFile) {
      throw this.createError('Media file not found', 'MEDIA_NOT_FOUND', 404);
    }

    try {
      let result: SpeakerAnalysisResult;

      if (provider === 'mock') {
        // Mock speaker analysis for testing
        result = await this.createMockSpeakerAnalysis(mediaFile, options);
      } else {
        // Extract audio for analysis
        const audioPath = await this.extractAudio(mediaFile.path, mediaId);
        
        if (provider === 'pyannote') {
          result = await this.analyzeWithPyannote(audioPath, mediaFile, options);
        } else if (provider === 'speechbrain') {
          result = await this.analyzeWithSpeechBrain(audioPath, mediaFile, options);
        } else {
          throw this.createError('Unsupported speaker analysis provider', 'INVALID_PROVIDER', 400);
        }
        
        // Cleanup temporary files
        await this.cleanupFile(audioPath);
      }

      // Link with existing transcription if requested
      if (useTranscription) {
        result = await this.linkWithTranscription(mediaId, result);
      }

      // Update database with speaker analysis results
      await this.updateMediaAnalysis(mediaId, result);

      return result;

    } catch (error) {
      this.emitError('speaker-analysis', error as Error, { mediaId });
      throw this.createError(`Speaker analysis failed: ${(error as Error).message}`, 'SPEAKER_ANALYSIS_FAILED');
    }
  }

  /**
   * Extract audio from media file for analysis
   */
  private async extractAudio(mediaPath: string, mediaId: string): Promise<string> {
    // Use the shared audio extraction service
    const { AudioExtractionService } = await import('./audio-extraction.service.js');
    const audioService = new AudioExtractionService({
      prisma: this.prisma,
      events: this.events
    });
    
    const extractedAudio = await audioService.extractAudio(mediaId, {
      format: 'wav',
      sampleRate: 16000,
      channels: 1
    });
    
    return extractedAudio.path;
  }

  /**
   * Create mock speaker analysis for testing
   */
  private async createMockSpeakerAnalysis(mediaFile: any, options: SpeakerAnalysisOptions): Promise<SpeakerAnalysisResult> {
    const duration = mediaFile.metadata?.duration || 120;
    const numSpeakers = Math.min(options.maxSpeakers || 3, 3);
    
    // Create mock speakers
    const speakers: Speaker[] = [];
    const segments: SpeakerSegment[] = [];
    const timeline: SpeakerTimelineEntry[] = [];
    
    for (let i = 0; i < numSpeakers; i++) {
      const speakerId = `speaker_${i + 1}`;
      const speakerLabel = `Speaker ${i + 1}`;
      
      speakers.push({
        id: speakerId,
        label: speakerLabel,
        totalDuration: 0,
        segmentCount: 0,
        averageConfidence: 0.85 + Math.random() * 0.1,
        characteristics: {
          pitch: ['low', 'medium', 'high'][i % 3] as 'low' | 'medium' | 'high',
          pace: ['slow', 'medium', 'fast'][Math.floor(Math.random() * 3)] as 'slow' | 'medium' | 'fast',
          energy: ['low', 'medium', 'high'][Math.floor(Math.random() * 3)] as 'low' | 'medium' | 'high'
        }
      });
    }

    // Create mock segments with realistic speaker changes
    let currentTime = 0;
    let segmentId = 0;
    let currentSpeakerIndex = 0;
    
    while (currentTime < duration) {
      const segmentDuration = Math.random() * 15 + 5; // 5-20 seconds per segment
      const endTime = Math.min(currentTime + segmentDuration, duration);
      const speakerId = speakers[currentSpeakerIndex].id;
      const speakerLabel = speakers[currentSpeakerIndex].label;
      
      const segment: SpeakerSegment = {
        id: segmentId++,
        speakerId,
        speakerLabel,
        start: currentTime,
        end: endTime,
        duration: endTime - currentTime,
        confidence: 0.8 + Math.random() * 0.15
      };
      
      segments.push(segment);
      timeline.push({
        timestamp: currentTime,
        speakerId,
        speakerLabel,
        duration: segment.duration
      });
      
      // Update speaker statistics
      speakers[currentSpeakerIndex].totalDuration += segment.duration;
      speakers[currentSpeakerIndex].segmentCount++;
      
      currentTime = endTime;
      
      // Change speaker occasionally (simulate conversation)
      if (Math.random() < 0.6) {
        currentSpeakerIndex = (currentSpeakerIndex + 1) % numSpeakers;
      }
    }
    
    // Calculate average confidence for each speaker
    speakers.forEach(speaker => {
      const speakerSegments = segments.filter(s => s.speakerId === speaker.id);
      speaker.averageConfidence = speakerSegments.reduce((sum, s) => sum + s.confidence, 0) / speakerSegments.length;
    });
    
    // Find dominant speaker
    const dominantSpeaker = speakers.reduce((prev, current) => 
      current.totalDuration > prev.totalDuration ? current : prev
    ).id;
    
    // Calculate speaker change frequency
    let changeCount = 0;
    for (let i = 1; i < segments.length; i++) {
      if (segments[i].speakerId !== segments[i - 1].speakerId) {
        changeCount++;
      }
    }
    const speakerChangeFrequency = (changeCount / duration) * 60; // Changes per minute
    
    return {
      speakers,
      segments,
      totalDuration: duration,
      dominantSpeaker,
      speakerChangeFrequency,
      timeline
    };
  }

  /**
   * Analyze speakers using Pyannote (real implementation)
   */
  private async analyzeWithPyannote(audioPath: string, mediaFile: any, options: SpeakerAnalysisOptions): Promise<SpeakerAnalysisResult> {
    const {
      minSpeakerDuration = 2.0,
      confidenceThreshold = 0.7,
      maxSpeakers = 10
    } = options;

    try {
      // Run pyannote.audio via Python subprocess
      const pythonScript = `
import sys
import json
import torch
from pyannote.audio import Pipeline
from pyannote.core import Annotation
import librosa
import numpy as np

def analyze_speakers(audio_path, min_duration=${minSpeakerDuration}, max_speakers=${maxSpeakers}):
    try:
        # Load the pretrained pipeline
        pipeline = Pipeline.from_pretrained(
            "pyannote/speaker-diarization-3.1",
            use_auth_token=True  # Requires HuggingFace token
        )
        
        # Apply the pipeline to the audio file
        diarization = pipeline(audio_path, num_speakers=max_speakers)
        
        # Get audio duration
        y, sr = librosa.load(audio_path)
        duration = librosa.duration(y=y, sr=sr)
        
        # Process diarization results
        speakers = {}
        segments = []
        timeline = []
        segment_id = 0
        
        for turn, _, speaker in diarization.itertracks(yield_label=True):
            if turn.duration < min_duration:
                continue
                
            speaker_id = f"speaker_{speaker}"
            speaker_label = f"Speaker {speaker}"
            
            # Initialize speaker if not seen
            if speaker_id not in speakers:
                speakers[speaker_id] = {
                    "id": speaker_id,
                    "label": speaker_label,
                    "totalDuration": 0,
                    "segmentCount": 0,
                    "averageConfidence": 0.85,  # Pyannote doesn't provide per-segment confidence
                    "characteristics": {
                        "pitch": "medium",  # Would need additional analysis
                        "pace": "medium",
                        "energy": "medium"
                    }
                }
            
            # Add segment
            segment = {
                "id": segment_id,
                "speakerId": speaker_id,
                "speakerLabel": speaker_label,
                "start": turn.start,
                "end": turn.end,
                "duration": turn.duration,
                "confidence": 0.85
            }
            
            segments.append(segment)
            timeline.append({
                "timestamp": turn.start,
                "speakerId": speaker_id,
                "speakerLabel": speaker_label,
                "duration": turn.duration
            })
            
            # Update speaker stats
            speakers[speaker_id]["totalDuration"] += turn.duration
            speakers[speaker_id]["segmentCount"] += 1
            
            segment_id += 1
        
        # Find dominant speaker
        dominant_speaker = max(speakers.keys(), 
                             key=lambda x: speakers[x]["totalDuration"]) if speakers else ""
        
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
            "timeline": timeline
        }
        
    except Exception as e:
        return {"error": str(e)}

if __name__ == "__main__":
    audio_path = sys.argv[1]
    result = analyze_speakers(audio_path)
    print(json.dumps(result))
`;

      // Write Python script to temporary file
      const scriptPath = path.join(this.tempDir, `pyannote_analysis_${Date.now()}.py`);
      await fs.writeFile(scriptPath, pythonScript);

      // Execute Python script
      const result = await this.executePythonScript(scriptPath, [audioPath]);
      
      // Clean up script
      await this.cleanupFile(scriptPath);

      if (result.error) {
        throw new Error(`Pyannote analysis failed: ${result.error}`);
      }

      return result as SpeakerAnalysisResult;

    } catch (error) {
      console.error('Pyannote analysis error:', error);
      throw this.createError(`Pyannote speaker analysis failed: ${(error as Error).message}`, 'PYANNOTE_ANALYSIS_FAILED');
    }
  }

  /**
   * Analyze speakers using SpeechBrain (real implementation)
   */
  private async analyzeWithSpeechBrain(audioPath: string, mediaFile: any, options: SpeakerAnalysisOptions): Promise<SpeakerAnalysisResult> {
    const {
      minSpeakerDuration = 2.0,
      confidenceThreshold = 0.7,
      maxSpeakers = 10
    } = options;

    try {
      // Run SpeechBrain via Python subprocess
      const pythonScript = `
import sys
import json
import torch
import torchaudio
from speechbrain.pretrained import SpeakerRecognition
from speechbrain.pretrained import VAD
import librosa
import numpy as np
from scipy.signal import find_peaks
from sklearn.cluster import AgglomerativeClustering

def analyze_speakers_speechbrain(audio_path, min_duration=${minSpeakerDuration}, max_speakers=${maxSpeakers}, confidence_threshold=${confidenceThreshold}):
    try:
        # Load pretrained models
        vad_model = VAD.from_hparams(source="speechbrain/vad-crdnn-libriparty", savedir="tmpdir_vad")
        speaker_model = SpeakerRecognition.from_hparams(
            source="speechbrain/spkrec-ecapa-voxceleb",
            savedir="tmpdir_speaker"
        )
        
        # Load audio
        signal, fs = torchaudio.load(audio_path)
        
        # Voice Activity Detection
        boundaries = vad_model.get_speech_segments(audio_path, large_chunk_size=30, small_chunk_size=10)
        
        # Extract speaker embeddings for each speech segment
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
            embedding = speaker_model.encode_batch(segment)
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
                "timeline": []
            }
        
        # Cluster embeddings to identify speakers
        embeddings_array = np.array(embeddings)
        n_clusters = min(max_speakers, len(embeddings))
        
        clustering = AgglomerativeClustering(
            n_clusters=n_clusters,
            linkage='ward'
        )
        speaker_labels = clustering.fit_predict(embeddings_array)
        
        # Get total duration
        duration = librosa.get_duration(path=audio_path)
        
        # Build speaker information
        speakers = {}
        segments = []
        timeline = []
        segment_id = 0
        
        for i, (segment_info, speaker_id) in enumerate(zip(segments_info, speaker_labels)):
            speaker_key = f"speaker_{speaker_id}"
            speaker_label = f"Speaker {speaker_id + 1}"
            
            # Initialize speaker if not seen
            if speaker_key not in speakers:
                speakers[speaker_key] = {
                    "id": speaker_key,
                    "label": speaker_label,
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
                # Calculate intra-cluster similarity
                similarities = []
                for j in range(len(cluster_embeddings)):
                    for k in range(j + 1, len(cluster_embeddings)):
                        sim = np.dot(cluster_embeddings[j], cluster_embeddings[k])
                        similarities.append(sim)
                confidence = np.mean(similarities) if similarities else confidence_threshold
            else:
                confidence = confidence_threshold
            
            # Add segment
            segment = {
                "id": segment_id,
                "speakerId": speaker_key,
                "speakerLabel": speaker_label,
                "start": segment_info['start'],
                "end": segment_info['end'],
                "duration": segment_info['duration'],
                "confidence": max(0.0, min(1.0, confidence))
            }
            
            segments.append(segment)
            timeline.append({
                "timestamp": segment_info['start'],
                "speakerId": speaker_key,
                "speakerLabel": speaker_label,
                "duration": segment_info['duration']
            })
            
            # Update speaker stats
            speakers[speaker_key]["totalDuration"] += segment_info['duration']
            speakers[speaker_key]["segmentCount"] += 1
            
            segment_id += 1
        
        # Update average confidence for each speaker
        for speaker_key in speakers:
            speaker_segments = [s for s in segments if s['speakerId'] == speaker_key]
            if speaker_segments:
                avg_conf = sum(s['confidence'] for s in speaker_segments) / len(speaker_segments)
                speakers[speaker_key]['averageConfidence'] = avg_conf
        
        # Find dominant speaker
        dominant_speaker = max(speakers.keys(), 
                             key=lambda x: speakers[x]["totalDuration"]) if speakers else ""
        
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
            "timeline": timeline
        }
        
    except Exception as e:
        return {"error": str(e)}

if __name__ == "__main__":
    audio_path = sys.argv[1]
    result = analyze_speakers_speechbrain(audio_path)
    print(json.dumps(result))
`;

      // Write Python script to temporary file
      const scriptPath = path.join(this.tempDir, `speechbrain_analysis_${Date.now()}.py`);
      await fs.writeFile(scriptPath, pythonScript);

      // Execute Python script
      const result = await this.executePythonScript(scriptPath, [audioPath]);
      
      // Clean up script
      await this.cleanupFile(scriptPath);

      if (result.error) {
        throw new Error(`SpeechBrain analysis failed: ${result.error}`);
      }

      return result as SpeakerAnalysisResult;

    } catch (error) {
      console.error('SpeechBrain analysis error:', error);
      throw this.createError(`SpeechBrain speaker analysis failed: ${(error as Error).message}`, 'SPEECHBRAIN_ANALYSIS_FAILED');
    }
  }

  /**
   * Link speaker analysis with existing transcription
   */
  private async linkWithTranscription(mediaId: string, speakerResult: SpeakerAnalysisResult): Promise<SpeakerAnalysisResult> {
    const transcriptionService = new TranscriptionService({
      prisma: this.prisma,
      events: this.events
    });
    
    const transcription = await transcriptionService.getTranscription(mediaId);
    
    if (!transcription) {
      return speakerResult; // No transcription to link
    }
    
    // Link transcription segments with speaker segments
    const linkedSegments: SpeakerSegment[] = [];
    const linkedTimeline: SpeakerTimelineEntry[] = [];
    
    for (const speakerSegment of speakerResult.segments) {
      // Find overlapping transcription segments
      const overlappingTranscripts = transcription.segments.filter(ts => 
        (ts.start >= speakerSegment.start && ts.start < speakerSegment.end) ||
        (ts.end > speakerSegment.start && ts.end <= speakerSegment.end) ||
        (ts.start <= speakerSegment.start && ts.end >= speakerSegment.end)
      );
      
      const combinedText = overlappingTranscripts.map(ts => ts.text.trim()).join(' ');
      
      linkedSegments.push({
        ...speakerSegment,
        text: combinedText || undefined
      });
      
      linkedTimeline.push({
        timestamp: speakerSegment.start,
        speakerId: speakerSegment.speakerId,
        speakerLabel: speakerSegment.speakerLabel,
        duration: speakerSegment.duration,
        text: combinedText || undefined
      });
    }
    
    return {
      ...speakerResult,
      segments: linkedSegments,
      timeline: linkedTimeline
    };
  }

  /**
   * Get existing speaker analysis for a media file
   */
  async getSpeakerAnalysis(mediaId: string): Promise<SpeakerAnalysisResult | null> {
    const mediaFile = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });
    
    if (!mediaFile?.analysis || typeof mediaFile.analysis !== 'object' || !('speakers' in mediaFile.analysis)) {
      return null;
    }
    
    return (mediaFile.analysis as any).speakers as SpeakerAnalysisResult;
  }

  /**
   * Export speaker timeline in various formats
   */
  async exportSpeakerTimeline(mediaId: string, format: 'json' | 'csv' | 'vtt'): Promise<string> {
    const analysis = await this.getSpeakerAnalysis(mediaId);
    if (!analysis) {
      throw this.createError('No speaker analysis found for media file', 'SPEAKER_ANALYSIS_NOT_FOUND', 404);
    }
    
    switch (format) {
      case 'json':
        return JSON.stringify(analysis, null, 2);
        
      case 'csv':
        return this.generateCSVTimeline(analysis);
        
      case 'vtt':
        return this.generateVTTTimeline(analysis);
        
      default:
        throw this.createError('Unsupported export format', 'INVALID_FORMAT', 400);
    }
  }

  /**
   * Generate CSV format timeline
   */
  private generateCSVTimeline(analysis: SpeakerAnalysisResult): string {
    const headers = ['Timestamp', 'Speaker ID', 'Speaker Label', 'Duration', 'End Time', 'Text'];
    const rows = [headers.join(',')];
    
    for (const entry of analysis.timeline) {
      const endTime = entry.timestamp + entry.duration;
      const text = entry.text ? `"${entry.text.replace(/"/g, '""')}"` : '';
      
      rows.push([
        entry.timestamp.toFixed(3),
        entry.speakerId,
        `"${entry.speakerLabel}"`,
        entry.duration.toFixed(3),
        endTime.toFixed(3),
        text
      ].join(','));
    }
    
    return rows.join('\n');
  }

  /**
   * Generate VTT format timeline with speaker labels
   */
  private generateVTTTimeline(analysis: SpeakerAnalysisResult): string {
    let vtt = 'WEBVTT\nNOTE Speaker Timeline\n\n';
    
    for (let i = 0; i < analysis.timeline.length; i++) {
      const entry = analysis.timeline[i];
      const startTime = this.formatTime(entry.timestamp);
      const endTime = this.formatTime(entry.timestamp + entry.duration);
      
      vtt += `${i + 1}\n`;
      vtt += `${startTime} --> ${endTime}\n`;
      vtt += `<v ${entry.speakerLabel}>${entry.text || '[Speaking]'}</v>\n\n`;
    }
    
    return vtt;
  }

  /**
   * Format time for VTT output
   */
  private formatTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    const wholeSeconds = Math.floor(secs);
    const milliseconds = Math.floor((secs - wholeSeconds) * 1000);
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${wholeSeconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`;
  }

  /**
   * Update media file analysis with speaker results
   */
  private async updateMediaAnalysis(mediaId: string, result: SpeakerAnalysisResult): Promise<void> {
    const existingMedia = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });
    
    const existingAnalysis = existingMedia?.analysis && typeof existingMedia.analysis === 'object' ? existingMedia.analysis as Record<string, any> : {};
    const updatedAnalysis = {
      ...existingAnalysis,
      speakers: {
        ...result,
        generatedAt: new Date().toISOString()
      }
    };
    
    await this.prisma.mediaFile.update({
      where: { id: mediaId },
      data: {
        analysis: updatedAnalysis
      }
    });
  }

  /**
   * Search for specific speakers across media files
   */
  async searchBySpeaker(speakerId: string, options: { projectId?: string; minDuration?: number } = {}): Promise<any[]> {
    const { projectId, minDuration = 0 } = options;
    
    const where: any = {
      analysis: {
        path: ['speakers', 'speakers'],
        array_contains: [{ id: speakerId }]
      }
    };
    
    if (projectId) where.projectId = projectId;
    
    const results = await this.prisma.mediaFile.findMany({
      where,
      select: {
        id: true,
        path: true,
        analysis: true,
        project: {
          select: { name: true }
        }
      }
    });
    
    return results.map(result => {
      const analysis = result.analysis as any;
      const speakerData = (analysis as any)?.speakers?.find((s: any) => s.id === speakerId);
      const speakerSegments = (analysis as any)?.segments?.filter((seg: any) => 
        seg.speakerId === speakerId && seg.duration >= minDuration
      ) || [];
      
      return {
        mediaId: result.id,
        mediaPath: result.path,
        projectName: result.project?.name,
        speaker: speakerData,
        segments: speakerSegments,
        totalParticipation: speakerData?.totalDuration || 0
      };
    });
  }

  /**
   * Execute Python script for speaker analysis
   */
  private async executePythonScript(scriptPath: string, args: string[]): Promise<any> {
    return new Promise((resolve, reject) => {
      // Try different Python commands
      const pythonCommands = ['python3', 'python'];
      let commandIndex = 0;

      const tryCommand = () => {
        if (commandIndex >= pythonCommands.length) {
          reject(new Error('No Python interpreter found. Please install Python 3.'));
          return;
        }

        const pythonCommand = pythonCommands[commandIndex];
        const childProcess = spawn(pythonCommand, [scriptPath, ...args], {
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env, PYTHONUNBUFFERED: '1' }
        });

        let stdout = '';
        let stderr = '';

        childProcess.stdout?.on('data', (data: any) => {
          stdout += data.toString();
        });

        childProcess.stderr?.on('data', (data: any) => {
          stderr += data.toString();
        });

        childProcess.on('error', (error: any) => {
          if (error.message.includes('ENOENT')) {
            // Command not found, try next one
            commandIndex++;
            tryCommand();
          } else {
            reject(new Error(`Python execution error: ${error.message}`));
          }
        });

        childProcess.on('close', (code: any) => {
          if (code !== 0) {
            reject(new Error(`Python script failed with code ${code}: ${stderr}`));
            return;
          }

          try {
            const result = JSON.parse(stdout.trim());
            resolve(result);
          } catch (parseError) {
            reject(new Error(`Failed to parse Python script output: ${stdout}`));
          }
        });
      };

      tryCommand();
    });
  }

  /**
   * Cleanup temporary files
   */
  private async cleanupFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      // Ignore cleanup errors
    }
  }

  /**
   * Override parent cleanup method
   */
  async cleanup(): Promise<void> {
    await super.cleanup();
  }
}