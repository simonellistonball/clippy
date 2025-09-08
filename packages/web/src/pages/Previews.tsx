import { Play, Download, Eye, Clock } from 'lucide-react';
import { useAppStore } from '../stores/app';

export function Previews() {
  const { currentProject } = useAppStore();

  // Mock preview data
  const previews = [
    {
      id: '1',
      name: 'Highlight Reel v1',
      editId: 'edit-1',
      duration: 120,
      format: 'MP4',
      quality: 'HD',
      createdAt: new Date().toISOString(),
      thumbnailUrl: '/api/previews/1/thumbnail',
      status: 'completed',
    },
    {
      id: '2',
      name: 'Interview Clips',
      editId: 'edit-2',
      duration: 300,
      format: 'WebM',
      quality: 'Full HD',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      thumbnailUrl: '/api/previews/2/thumbnail',
      status: 'processing',
    },
    {
      id: '3',
      name: 'B-Roll Collection',
      editId: 'edit-3',
      duration: 45,
      format: 'MP4',
      quality: 'HD',
      createdAt: new Date(Date.now() - 172800000).toISOString(),
      thumbnailUrl: '/api/previews/3/thumbnail',
      status: 'completed',
    },
  ];

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!currentProject) {
    return (
      <div className="p-8 text-center">
        <Play className="w-16 h-16 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">No Project Selected</h3>
        <p className="text-gray-600">
          Select or create a project to view previews
        </p>
      </div>
    );
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Previews</h1>
        <p className="text-gray-600 mt-1">
          View and download preview renders of your edits
        </p>
      </div>

      {/* Empty state */}
      {previews.length === 0 && (
        <div className="text-center py-12">
          <Play className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No previews yet</h3>
          <p className="text-gray-600 mb-6">
            Create edits and generate previews to see them here
          </p>
        </div>
      )}

      {/* Previews grid */}
      {previews.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {previews.map((preview) => (
            <div key={preview.id} className="card p-0 overflow-hidden hover:shadow-lg transition-shadow">
              {/* Thumbnail */}
              <div className="relative aspect-video bg-gray-200 flex items-center justify-center">
                {preview.status === 'processing' ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
                    <span className="text-gray-500 text-sm">Processing...</span>
                  </div>
                ) : (
                  <>
                    <Play className="w-12 h-12 text-gray-400" />
                    <div className="absolute inset-0 bg-black bg-opacity-50 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center">
                      <button className="btn-primary px-4 py-2 flex items-center gap-2">
                        <Eye className="w-4 h-4" />
                        Preview
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Content */}
              <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <h3 className="font-medium text-gray-900 line-clamp-1">
                    {preview.name}
                  </h3>
                  <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                    preview.status === 'completed' 
                      ? 'bg-green-100 text-green-700' 
                      : 'bg-yellow-100 text-yellow-700'
                  }`}>
                    {preview.status}
                  </div>
                </div>

                <div className="space-y-2 text-sm text-gray-600 mb-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{formatDuration(preview.duration)}</span>
                    </div>
                    <span>{preview.format}</span>
                    <span>{preview.quality}</span>
                  </div>
                  <div className="text-xs text-gray-500">
                    Created {formatDate(preview.createdAt)}
                  </div>
                </div>

                {/* Actions */}
                {preview.status === 'completed' && (
                  <div className="flex items-center gap-2">
                    <button className="btn-outline flex-1 px-3 py-2 text-sm flex items-center justify-center gap-2">
                      <Eye className="w-4 h-4" />
                      View
                    </button>
                    <button className="btn-primary px-3 py-2 text-sm flex items-center gap-2">
                      <Download className="w-4 h-4" />
                      Download
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}