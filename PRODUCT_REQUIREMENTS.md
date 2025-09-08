# Clippy MCP Server - Product Requirements Document

## Executive Summary
Clippy is an MCP (Model Context Protocol) server that enables LLMs to intelligently extract, analyze, and compile clips from video and audio content, with a focus on long-form interview videos.

## Problem Statement
Content creators and editors spend significant time manually reviewing hours of interview footage to identify interesting moments and create highlight reels. This process is time-consuming, tedious, and often results in missed opportunities for compelling content.

## Solution Overview
An MCP server with web visualization that provides tools for LLMs to:
- Extract and analyze video/audio content with non-destructive editing
- Identify interesting segments based on various criteria
- Automatically generate clip compilations from multiple sources
- Enable intelligent content curation through natural language queries
- Maintain edit sessions across multiple interactions
- Provide visual timeline representation through web interface

## Core Features

### 1. Non-Destructive Editing System
- **Reference-based Architecture**: Never modify original media files
- **Edit Decision Lists (EDL)**: Store all edits as metadata in open formats
- **Version Control**: Track changes with undo/redo capabilities
- **Smart Rendering**: Only process media when final output is needed

### 2. Media File Management
- **Load Media**: Accept various video/audio/image formats (MP4, AVI, MOV, MP3, WAV, JPG, PNG, etc.)
- **Media Info**: Extract metadata (duration, resolution, bitrate, codec information)
- **File Listing**: Browse and manage multiple media files in a project
- **Project Organization**: Group media and edits into persistent projects

### 3. Content Analysis
- **Transcript Extraction**: Generate time-coded transcripts using speech-to-text
- **Scene Detection**: Identify scene changes and visual transitions
- **Audio Analysis**: Detect silence, music, speech patterns, and audio levels
- **Speaker Diarization**: Identify and label different speakers in interviews

### 4. Clip Extraction
- **Time-based Extraction**: Extract clips using start/end timestamps
- **Content-based Extraction**: Find clips based on transcript search
- **Smart Boundaries**: Automatically adjust clip boundaries to natural speech breaks
- **Multiple Format Export**: Support various output formats and resolutions

### 5. Intelligent Compilation
- **Highlight Reels**: Automatically compile best moments based on criteria
- **Thematic Collections**: Group clips by topic or theme
- **Multi-source Editing**: Insert clips from multiple videos at specific points
- **Still Image Support**: Add images with duration and Ken Burns effects
- **B-roll Integration**: Automatically or manually insert supplementary footage
- **Transitions**: Add basic transitions between clips and images
- **Audio Normalization**: Ensure consistent audio levels across clips

### 6. Multi-Session Persistence
- **Project Management**: Create and manage multiple projects
- **Edit History**: Save and restore edit sessions
- **Clip Library**: Build reusable clip collections
- **Version Control**: Track edit versions with rollback capability
- **Auto-save**: Continuous saving of edit decisions

### 7. Visual Web Interface
- **Timeline Editor**: Drag-and-drop visual timeline
- **Media Browser**: Preview and organize media files
- **Real-time Preview**: See edits as they're made
- **Render Queue**: Monitor export progress
- **Collaborative View**: Share project state between MCP and web

### 8. LLM Integration Features
- **Natural Language Queries**: "Find all moments where they discuss AI"
- **Sentiment Analysis**: Identify emotional high points or controversial moments
- **Topic Clustering**: Group content by discussed topics
- **Summary Generation**: Create text summaries of video content

## User Stories

### Content Creator
- As a content creator, I want to extract all funny moments from a 2-hour podcast so I can create a highlights video
- As a content creator, I want to find all mentions of specific topics across multiple interviews for a compilation video

### Video Editor
- As an editor, I want to quickly identify and extract guest introductions from multiple interview videos
- As an editor, I want to automatically remove long silences and generate a tighter edit
- As an editor, I want to insert B-roll footage at specific points to illustrate discussed topics
- As an editor, I want to add still images with pan/zoom effects between video segments

### Researcher
- As a researcher, I want to extract all statements about a specific topic with accurate timestamps for citation
- As a researcher, I want to generate searchable transcripts of interview content

## Technical Requirements

### Core Principles
- **Non-Destructive Operations**: All edits stored as metadata, originals untouched
- **Open Standards**: Use OTIO, EDL, and other industry formats
- **Shared State**: Single source of truth accessible by both MCP and web
- **Lazy Processing**: Render only when explicitly requested

### Performance
- Handle video files up to 10GB in size
- Process 1 hour of video in under 5 minutes for basic operations
- Support concurrent processing of multiple clips

### Compatibility
- Support common video formats: MP4, AVI, MOV, MKV, WEBM
- Support common audio formats: MP3, WAV, AAC, FLAC
- Work with various codecs: H.264, H.265, VP9, AV1

### Quality
- Maintain original video quality in extracted clips
- Accurate frame-level cutting
- Preserve audio sync

### Integration
- Full MCP protocol compliance
- Async operation support for long-running tasks
- Progress reporting for lengthy operations
- Error handling with meaningful messages

## Success Metrics
- Reduce time to create highlight reels by 80%
- Extract clips with 95% accuracy for transcript-based searches
- Support processing of 90% of common video formats without conversion
- Enable creation of compilation videos with minimal manual intervention

## Constraints
- Must work within MCP server limitations
- Cannot perform real-time video streaming
- Limited to local file processing (no cloud storage integration in v1)
- Dependent on ffmpeg for media processing

## Future Enhancements (v2+)
- Cloud storage integration
- Real-time collaboration features
- Advanced video effects and filters
- AI-powered video summarization
- Multi-language support
- Integration with popular video editing software
- Batch processing capabilities
- Custom ML models for content classification