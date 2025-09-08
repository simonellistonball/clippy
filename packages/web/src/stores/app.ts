import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { Project, MediaFile, Edit } from '../lib/api';

interface AppState {
  // Current active project
  currentProject: Project | null;
  setCurrentProject: (project: Project | null) => void;
  
  // Projects
  projects: Project[];
  setProjects: (projects: Project[]) => void;
  
  // Media files
  mediaFiles: MediaFile[];
  setMediaFiles: (files: MediaFile[]) => void;
  addMediaFile: (file: MediaFile) => void;
  removeMediaFile: (id: string) => void;
  
  // Edits
  edits: Edit[];
  setEdits: (edits: Edit[]) => void;
  currentEdit: Edit | null;
  setCurrentEdit: (edit: Edit | null) => void;
  
  // UI State
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  
  // Loading states
  loading: {
    projects: boolean;
    media: boolean;
    edits: boolean;
  };
  setLoading: (key: keyof AppState['loading'], value: boolean) => void;
  
  // WebSocket connection
  wsConnected: boolean;
  setWsConnected: (connected: boolean) => void;
}

export const useAppStore = create<AppState>()(
  devtools(
    (set) => ({
      // Project state
      currentProject: null,
      setCurrentProject: (project) => set({ currentProject: project }),
      
      projects: [],
      setProjects: (projects) => set({ projects }),
      
      // Media state
      mediaFiles: [],
      setMediaFiles: (mediaFiles) => set({ mediaFiles }),
      addMediaFile: (file) => set((state) => ({ 
        mediaFiles: [...state.mediaFiles, file] 
      })),
      removeMediaFile: (id) => set((state) => ({ 
        mediaFiles: state.mediaFiles.filter(f => f.id !== id) 
      })),
      
      // Edit state
      edits: [],
      setEdits: (edits) => set({ edits }),
      currentEdit: null,
      setCurrentEdit: (edit) => set({ currentEdit: edit }),
      
      // UI state
      sidebarOpen: true,
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      
      // Loading states
      loading: {
        projects: false,
        media: false,
        edits: false,
      },
      setLoading: (key, value) => set((state) => ({ 
        loading: { ...state.loading, [key]: value } 
      })),
      
      // WebSocket
      wsConnected: false,
      setWsConnected: (wsConnected) => set({ wsConnected }),
    }),
    {
      name: 'clippy-app-store',
    }
  )
);