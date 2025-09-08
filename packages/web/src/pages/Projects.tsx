import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, FolderOpen, Calendar, Edit } from 'lucide-react';
import { projectsApi } from '../lib/api';
import type { Project } from '../lib/api';
import { useAppStore } from '../stores/app';
import { CreateProjectDialog } from '../components/CreateProjectDialog';

export function Projects() {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const { currentProject, setCurrentProject, setLoading } = useAppStore();
  const queryClient = useQueryClient();

  // Fetch projects
  const { data, isLoading, error } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  const projects = data?.data.items || [];

  // Create project mutation
  const createProjectMutation = useMutation({
    mutationFn: projectsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setShowCreateDialog(false);
    },
  });

  // Open project handler (client-side only)
  const handleOpenProject = (project: Project) => {
    setCurrentProject(project);
    // Optionally navigate to a project-specific page or dashboard
    // navigate(`/project/${project.id}`);
  };

  useEffect(() => {
    setLoading('projects', isLoading);
  }, [isLoading, setLoading]);


  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  if (error) {
    return (
      <div className="p-8">
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <h3 className="text-red-800 font-medium">Error loading projects</h3>
          <p className="text-red-600 text-sm mt-1">
            {error instanceof Error ? error.message : 'Unknown error occurred'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
          <p className="text-gray-600 mt-1">
            Manage your video editing projects
          </p>
          {currentProject && (
            <div className="mt-2 text-sm">
              <span className="text-primary-600 font-medium">Current: </span>
              <span className="text-gray-700">{currentProject.name}</span>
            </div>
          )}
        </div>
        <button
          onClick={() => setShowCreateDialog(true)}
          className="btn-primary px-4 py-2 flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          New Project
        </button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && projects.length === 0 && (
        <div className="text-center py-12">
          <FolderOpen className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No projects yet</h3>
          <p className="text-gray-600 mb-6">
            Get started by creating your first video editing project
          </p>
          <button
            onClick={() => setShowCreateDialog(true)}
            className="btn-primary px-6 py-2"
          >
            Create Project
          </button>
        </div>
      )}

      {/* Projects grid */}
      {!isLoading && projects.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project) => {
            const isCurrentProject = currentProject?.id === project.id;
            return (
            <div key={project.id} className={`card hover:shadow-md transition-shadow ${isCurrentProject ? 'ring-2 ring-primary-500 bg-primary-50' : ''}`}>
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="font-medium text-gray-900 mb-1">{project.name}</h3>
                  {project.description && (
                    <p className="text-gray-600 text-sm line-clamp-2">
                      {project.description}
                    </p>
                  )}
                </div>
                <button className="p-1 rounded hover:bg-gray-100 transition-colors">
                  <Edit className="w-4 h-4 text-gray-400" />
                </button>
              </div>
              
              <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
                <span>{(project as any)._count?.edits || 0} edits</span>
                <span>{(project as any)._count?.clips || 0} clips</span>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Calendar className="w-3 h-3" />
                  {formatDate(project.updatedAt)}
                </div>
                <button
                  onClick={() => handleOpenProject(project)}
                  className={`px-3 py-1 text-xs ${isCurrentProject ? 'btn-primary' : 'btn-outline'}`}
                >
                  {isCurrentProject ? 'Current' : 'Open'}
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Create Project Dialog */}
      {showCreateDialog && (
        <CreateProjectDialog
          open={showCreateDialog}
          onClose={() => setShowCreateDialog(false)}
          onSubmit={(data) => createProjectMutation.mutate(data)}
          isLoading={createProjectMutation.isPending}
        />
      )}
    </div>
  );
}