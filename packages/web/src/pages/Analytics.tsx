import { BarChart3, TrendingUp, Clock, Film } from 'lucide-react';
import { useAppStore } from '../stores/app';

export function Analytics() {
  const { currentProject } = useAppStore();

  // Mock analytics data
  const stats = {
    totalProjects: 12,
    totalMediaFiles: 145,
    totalEditTime: 28.5, // hours
    totalExports: 34,
    storageUsed: 15.2, // GB
  };

  const recentActivity = [
    { action: 'Created highlight reel', project: 'Interview Series', time: '2 hours ago' },
    { action: 'Imported 5 media files', project: 'Marketing Campaign', time: '4 hours ago' },
    { action: 'Exported final cut', project: 'Product Demo', time: '1 day ago' },
    { action: 'Added B-roll footage', project: 'Interview Series', time: '2 days ago' },
  ];

  if (!currentProject) {
    return (
      <div className="p-8 text-center">
        <BarChart3 className="w-16 h-16 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">No Project Selected</h3>
        <p className="text-gray-600">
          Select or create a project to view analytics
        </p>
      </div>
    );
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
        <p className="text-gray-600 mt-1">
          Track your editing progress and project statistics
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
        <div className="card text-center">
          <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mx-auto mb-3">
            <Film className="w-6 h-6 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{stats.totalProjects}</div>
          <div className="text-gray-600 text-sm">Projects</div>
        </div>

        <div className="card text-center">
          <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mx-auto mb-3">
            <Film className="w-6 h-6 text-green-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{stats.totalMediaFiles}</div>
          <div className="text-gray-600 text-sm">Media Files</div>
        </div>

        <div className="card text-center">
          <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mx-auto mb-3">
            <Clock className="w-6 h-6 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{stats.totalEditTime}h</div>
          <div className="text-gray-600 text-sm">Edit Time</div>
        </div>

        <div className="card text-center">
          <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mx-auto mb-3">
            <TrendingUp className="w-6 h-6 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{stats.totalExports}</div>
          <div className="text-gray-600 text-sm">Exports</div>
        </div>

        <div className="card text-center">
          <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center mx-auto mb-3">
            <BarChart3 className="w-6 h-6 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{stats.storageUsed}GB</div>
          <div className="text-gray-600 text-sm">Storage</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Activity */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          <div className="space-y-4">
            {recentActivity.map((activity, index) => (
              <div key={index} className="flex items-center gap-4">
                <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <div className="w-2 h-2 bg-primary-600 rounded-full"></div>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-gray-900 font-medium">{activity.action}</p>
                  <p className="text-gray-600 text-sm">{activity.project}</p>
                </div>
                <div className="text-gray-500 text-sm whitespace-nowrap">
                  {activity.time}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Project Stats */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {currentProject.name} Statistics
          </h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Total Edits</span>
              <span className="font-medium">{currentProject.editCount}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Total Clips</span>
              <span className="font-medium">{currentProject.clipCount}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Last Activity</span>
              <span className="font-medium">
                {new Date(currentProject.updatedAt).toLocaleDateString()}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Created</span>
              <span className="font-medium">
                {new Date(currentProject.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}