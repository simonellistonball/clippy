import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Upload, Film, Image, Music, Search } from 'lucide-react';
import { mediaApi } from '../lib/api';
import type { MediaFile } from '../lib/api';
import { useAppStore } from '../stores/app';
import { clsx } from 'clsx';

export function MediaLibrary() {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const { currentProject } = useAppStore();

  // Fetch media files
  const { data, isLoading, error } = useQuery({
    queryKey: ['media', currentProject?.id],
    queryFn: () => mediaApi.list({ projectId: currentProject?.id }),
    enabled: !!currentProject,
  });

  const mediaFiles = data?.data.media || [];

  // Filter media files
  const filteredMedia = mediaFiles.filter((file) => {
    const matchesSearch = !searchQuery || 
      file.path.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || file.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const getFileIcon = (type: MediaFile['type']) => {
    switch (type) {
      case 'video': return Film;
      case 'audio': return Music;
      case 'image': return Image;
      default: return Film;
    }
  };

  const formatFileSize = (bytes: number) => {
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  if (!currentProject) {
    return (
      <div className="p-8 text-center">
        <Film className="w-16 h-16 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">No Project Selected</h3>
        <p className="text-gray-600">
          Select or create a project to view media files
        </p>
      </div>
    );
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Media Library</h1>
          <p className="text-gray-600 mt-1">
            Import and manage your video, audio, and image files
          </p>
        </div>
        <button className="btn-primary px-4 py-2 flex items-center gap-2">
          <Upload className="w-5 h-5" />
          Import Media
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 mb-6">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search media files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input pl-10"
          />
        </div>

        {/* Type filter */}
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="input w-32"
        >
          <option value="all">All Types</option>
          <option value="video">Video</option>
          <option value="audio">Audio</option>
          <option value="image">Images</option>
        </select>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <h3 className="text-red-800 font-medium">Error loading media files</h3>
          <p className="text-red-600 text-sm mt-1">
            {error instanceof Error ? error.message : 'Unknown error occurred'}
          </p>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && filteredMedia.length === 0 && (
        <div className="text-center py-12">
          <Film className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {searchQuery || typeFilter !== 'all' ? 'No matching media files' : 'No media files'}
          </h3>
          <p className="text-gray-600 mb-6">
            {searchQuery || typeFilter !== 'all' 
              ? 'Try adjusting your search or filters'
              : 'Import your first video, audio, or image files to get started'
            }
          </p>
          {!searchQuery && typeFilter === 'all' && (
            <button className="btn-primary px-6 py-2">
              Import Media
            </button>
          )}
        </div>
      )}

      {/* Media grid */}
      {!isLoading && !error && filteredMedia.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredMedia.map((file) => {
            const Icon = getFileIcon(file.type);
            return (
              <div key={file.id} className="card p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-3 mb-3">
                  <div className={clsx(
                    'p-2 rounded-md',
                    file.type === 'video' && 'bg-blue-100 text-blue-600',
                    file.type === 'audio' && 'bg-green-100 text-green-600',
                    file.type === 'image' && 'bg-purple-100 text-purple-600'
                  )}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-gray-900 truncate text-sm">
                      {file.path.split('/').pop() || 'Unknown file'}
                    </h3>
                    <p className="text-xs text-gray-500 capitalize">{file.type}</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-gray-600">
                  {file.metadata.duration && (
                    <div className="flex justify-between">
                      <span>Duration:</span>
                      <span>{formatDuration(file.metadata.duration)}</span>
                    </div>
                  )}
                  {file.metadata.resolution && (
                    <div className="flex justify-between">
                      <span>Resolution:</span>
                      <span>{file.metadata.resolution.width}×{file.metadata.resolution.height}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Size:</span>
                    <span>{formatFileSize(file.metadata.size)}</span>
                  </div>
                </div>

                {/* Analysis status */}
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-gray-500">Analysis:</span>
                    <div className="flex gap-1">
                      <span className={clsx(
                        'px-1.5 py-0.5 rounded text-xs',
                        file.analysisStatus.transcript === 'completed' && 'bg-green-100 text-green-700',
                        file.analysisStatus.transcript === 'processing' && 'bg-yellow-100 text-yellow-700',
                        file.analysisStatus.transcript === 'pending' && 'bg-gray-100 text-gray-600'
                      )}>
                        T
                      </span>
                      <span className={clsx(
                        'px-1.5 py-0.5 rounded text-xs',
                        file.analysisStatus.scenes === 'completed' && 'bg-green-100 text-green-700',
                        file.analysisStatus.scenes === 'processing' && 'bg-yellow-100 text-yellow-700',
                        file.analysisStatus.scenes === 'pending' && 'bg-gray-100 text-gray-600'
                      )}>
                        S
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}