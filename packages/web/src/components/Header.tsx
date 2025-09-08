import { Menu, Settings, Bell, User } from 'lucide-react';
import { useAppStore } from '../stores/app';
import { clsx } from 'clsx';

export function Header() {
  const { sidebarOpen, setSidebarOpen, currentProject, wsConnected } = useAppStore();

  return (
    <header className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 rounded-md hover:bg-gray-100 transition-colors"
          title="Toggle sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>
        
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-gray-900">Clippy</h1>
          {currentProject && (
            <>
              <span className="text-gray-400">/</span>
              <span className="text-gray-600">{currentProject.name}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* WebSocket status indicator */}
        <div
          className={clsx(
            'w-2 h-2 rounded-full',
            wsConnected ? 'bg-green-500' : 'bg-red-500'
          )}
          title={wsConnected ? 'Connected' : 'Disconnected'}
        />
        
        {/* Actions */}
        <button className="p-2 rounded-md hover:bg-gray-100 transition-colors" title="Notifications">
          <Bell className="w-5 h-5" />
        </button>
        
        <button className="p-2 rounded-md hover:bg-gray-100 transition-colors" title="Settings">
          <Settings className="w-5 h-5" />
        </button>
        
        <button className="p-2 rounded-md hover:bg-gray-100 transition-colors" title="Profile">
          <User className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}