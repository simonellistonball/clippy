import { useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Scissors, Plus } from 'lucide-react';
import { useAppStore } from '../stores/app';
import { clsx } from 'clsx';

export function TimelineEditor() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime] = useState(0);
  const [zoom, setZoom] = useState(1);
  const { currentProject } = useAppStore();

  // Mock timeline data
  const tracks = [
    {
      id: 'video-1',
      name: 'Video Track 1',
      type: 'video',
      clips: [
        { id: '1', start: 0, duration: 30, name: 'Intro.mp4', color: 'bg-blue-500' },
        { id: '2', start: 30, duration: 45, name: 'Main.mp4', color: 'bg-green-500' },
        { id: '3', start: 75, duration: 20, name: 'Outro.mp4', color: 'bg-purple-500' },
      ],
    },
    {
      id: 'audio-1',
      name: 'Audio Track 1',
      type: 'audio',
      clips: [
        { id: '4', start: 0, duration: 95, name: 'Background.mp3', color: 'bg-orange-500' },
      ],
    },
    {
      id: 'audio-2',
      name: 'Audio Track 2',
      type: 'audio',
      clips: [
        { id: '5', start: 10, duration: 15, name: 'Sound1.wav', color: 'bg-red-500' },
        { id: '6', start: 60, duration: 10, name: 'Sound2.wav', color: 'bg-red-500' },
      ],
    },
  ];

  const totalDuration = Math.max(...tracks.flatMap(track => 
    track.clips.map(clip => clip.start + clip.duration)
  ));

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const getClipPosition = (start: number, duration: number) => {
    const left = (start / totalDuration) * 100;
    const width = (duration / totalDuration) * 100;
    return { left: `${left}%`, width: `${width}%` };
  };

  if (!currentProject) {
    return (
      <div className="p-8 text-center">
        <Scissors className="w-16 h-16 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">No Project Selected</h3>
        <p className="text-gray-600">
          Select or create a project to start editing
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-900">
      {/* Preview Area */}
      <div className="h-64 bg-black border-b border-gray-700 flex items-center justify-center">
        <div className="text-center">
          <div className="w-64 h-36 bg-gray-800 rounded-lg flex items-center justify-center mb-4">
            <Play className="w-12 h-12 text-gray-400" />
          </div>
          <p className="text-gray-400 text-sm">Video preview will appear here</p>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <button className="p-2 rounded hover:bg-gray-700 transition-colors">
                <SkipBack className="w-5 h-5 text-white" />
              </button>
              <button 
                onClick={() => setIsPlaying(!isPlaying)}
                className="p-3 rounded-full bg-primary-600 hover:bg-primary-700 transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 text-white" />
                ) : (
                  <Play className="w-5 h-5 text-white ml-0.5" />
                )}
              </button>
              <button className="p-2 rounded hover:bg-gray-700 transition-colors">
                <SkipForward className="w-5 h-5 text-white" />
              </button>
            </div>
            
            <div className="text-white text-sm font-mono">
              {formatTime(currentTime)} / {formatTime(totalDuration)}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-gray-400 text-sm">Zoom:</span>
              <input
                type="range"
                min="0.1"
                max="5"
                step="0.1"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-20"
              />
              <span className="text-white text-sm w-8">{zoom.toFixed(1)}x</span>
            </div>
            
            <button className="btn-primary px-3 py-1 text-sm flex items-center gap-1">
              <Plus className="w-4 h-4" />
              Add Track
            </button>
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="flex-1 flex overflow-hidden">
        {/* Track Headers */}
        <div className="w-48 bg-gray-800 border-r border-gray-700 flex flex-col">
          <div className="h-12 border-b border-gray-700 flex items-center px-4">
            <span className="text-gray-400 text-sm font-medium">Tracks</span>
          </div>
          {tracks.map((track) => (
            <div key={track.id} className="h-16 border-b border-gray-700 flex items-center px-4">
              <div className="flex items-center gap-2">
                <div className={clsx(
                  'w-3 h-3 rounded',
                  track.type === 'video' ? 'bg-blue-500' : 'bg-green-500'
                )} />
                <span className="text-white text-sm">{track.name}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Timeline Content */}
        <div className="flex-1 overflow-x-auto">
          <div className="relative" style={{ width: `${100 * zoom}%` }}>
            {/* Time ruler */}
            <div className="h-12 border-b border-gray-700 bg-gray-800 flex items-end px-4">
              <div className="flex-1 relative">
                {Array.from({ length: Math.ceil(totalDuration / 10) }, (_, i) => (
                  <div
                    key={i}
                    className="absolute text-gray-400 text-xs"
                    style={{ left: `${(i * 10 / totalDuration) * 100}%` }}
                  >
                    {formatTime(i * 10)}
                  </div>
                ))}
              </div>
            </div>

            {/* Tracks */}
            {tracks.map((track) => (
              <div key={track.id} className="timeline-track">
                {track.clips.map((clip) => (
                  <div
                    key={clip.id}
                    className={clsx('timeline-clip', clip.color)}
                    style={getClipPosition(clip.start, clip.duration)}
                  >
                    <div className="truncate">{clip.name}</div>
                  </div>
                ))}
              </div>
            ))}

            {/* Playhead */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none z-10"
              style={{ left: `${(currentTime / totalDuration) * 100}%` }}
            >
              <div className="absolute -top-1 -left-1 w-3 h-3 bg-red-500 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}