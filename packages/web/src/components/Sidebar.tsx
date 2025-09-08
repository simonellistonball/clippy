import { NavLink } from 'react-router-dom';
import { 
  FolderOpen, 
  Film, 
  Scissors, 
  Play, 
  BarChart3, 
  Plus 
} from 'lucide-react';
import { useAppStore } from '../stores/app';
import { clsx } from 'clsx';

const navigation = [
  { name: 'Projects', href: '/projects', icon: FolderOpen },
  { name: 'Media Library', href: '/media', icon: Film },
  { name: 'Timeline Editor', href: '/editor', icon: Scissors },
  { name: 'Previews', href: '/previews', icon: Play },
  { name: 'Analytics', href: '/analytics', icon: BarChart3 },
];

export function Sidebar() {
  const { currentProject } = useAppStore();

  return (
    <div className="sidebar">
      {/* Logo/Brand */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary-600 rounded-md flex items-center justify-center">
            <Scissors className="w-5 h-5 text-white" />
          </div>
          <span className="font-semibold text-gray-900">Clippy</span>
        </div>
      </div>

      {/* Project Info */}
      {currentProject && (
        <div className="p-4 bg-gray-50 border-b border-gray-200">
          <div className="text-sm text-gray-600">Current Project</div>
          <div className="font-medium text-gray-900 truncate">
            {currentProject.name}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            {currentProject.editCount} edits • {currentProject.clipCount} clips
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-2">
          {navigation.map((item) => (
            <li key={item.name}>
              <NavLink
                to={item.href}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-100 text-primary-700'
                      : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                  )
                }
              >
                <item.icon className="w-5 h-5" />
                {item.name}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Quick Actions */}
      <div className="p-4 border-t border-gray-200">
        <button className="w-full btn-primary px-3 py-2 text-sm flex items-center gap-2">
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>
    </div>
  );
}