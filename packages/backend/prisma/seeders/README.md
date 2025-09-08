# Database Seeders

This directory contains database seeder scripts that populate the database with sample data for development and testing purposes.

## Overview

The seeders are organized into separate files by entity type:

- **`projects.ts`** - Creates sample video editing projects
- **`media-files.ts`** - Creates sample media files (videos, audio, images) linked to projects
- **`edits.ts`** - Creates sample video edit timelines with OTIO format data
- **`jobs.ts`** - Creates sample background processing jobs in various states

## Usage

### Run all seeders
```bash
npm run db:seed
```

### Manual seeding (development)
```bash
tsx prisma/seed.ts
```

## Seeded Data

### Projects (5 items)
- Demo Project
- Marketing Campaign 2024  
- Product Tutorial Series
- Client Work - ABC Corp
- Personal Vacation Clips

### Media Files (8 items)
- Video files (.mp4, .mov)
- Audio files (.wav, .mp3, .aiff)
- Image files (.png, .svg)

### Edits (5 items)
- Complete OTIO timeline data
- Multiple tracks (video, audio, graphics)
- Effects and transitions
- Markers and chapters

### Jobs (11 items)
- Various job types: IMPORT, TRANSCRIBE, ANALYZE, RENDER, PROXY, EXTRACT, COMPILE
- Different statuses: QUEUED, PROCESSING, COMPLETED, FAILED, CANCELLED, RETRYING
- Realistic payload and result data

## Features

- **UUID Support**: Automatically enables PostgreSQL UUID extensions
- **Foreign Key Relationships**: Properly links related data
- **Realistic Data**: Uses production-like metadata and settings
- **Clean Reset**: Clears existing data before seeding
- **Progress Logging**: Shows detailed progress during seeding

## Database Extensions

The seeder automatically enables these PostgreSQL extensions:
- `pgcrypto` - for `gen_random_uuid()` function
- `uuid-ossp` - alternative UUID generation (fallback)

## OTIO Timeline Format

Edits use OpenTimelineIO (OTIO) format for timeline data, which includes:
- Multiple tracks (video, audio, graphics)
- Clips with source ranges and media references
- Effects and transformations
- Markers and metadata

This format is industry-standard and compatible with most professional video editing tools.