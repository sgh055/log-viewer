import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { invoke } from '@tauri-apps/api/core';
import { persist } from 'zustand/middleware';

export interface HighlightRule {
  id: string;
  keyword: string;
  colorClass: string;
  enabled: boolean;
}

export interface LogLevelRule {
  id: string;
  keyword: string;
  colorClass: string;
  enabled: boolean;
}

export interface LogTab {
  id: string;
  path: string;
  name: string;
  lines: string[];
  isTailing: boolean;
  isRecording: boolean;
  autoScroll: boolean;
  scrollTop: number;
}

interface LogStore {
  tabs: LogTab[];
  activeTabId: string | null;
  searchTerm: string;
  theme: 'dark' | 'light';
  recentFiles: string[];
  
  // Rules
  highlightRules: HighlightRule[];
  logLevelRules: LogLevelRule[];
  isLogColoringEnabled: boolean;

  // UI States (Modals) - 전역 관리
  isHighlightModalOpen: boolean;
  isLogLevelModalOpen: boolean;

  // Actions
  addTab: (path: string) => Promise<void>;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  updateLog: (path: string, newLines: string[]) => void;
  truncateLog: (path: string) => void;
  setAutoScroll: (id: string, auto: boolean) => void;
  setRecording: (id: string, recording: boolean) => void;
  setSearchTerm: (term: string) => void;
  clearLogs: (id: string) => void;
  toggleTheme: () => void;
  clearRecentFiles: () => void;
  
  // Highlight Actions
  addHighlightRule: (keyword: string, colorClass: string) => void;
  removeHighlightRule: (id: string) => void;
  toggleHighlightRule: (id: string) => void;

  // Log Level Actions
  addLogLevelRule: (keyword: string, colorClass: string) => void;
  removeLogLevelRule: (id: string) => void;
  updateLogLevelRule: (id: string, colorClass: string) => void;
  toggleLogColoring: () => void;

  // UI Actions
  setHighlightModal: (isOpen: boolean) => void;
  setLogLevelModal: (isOpen: boolean) => void;
}

const DEFAULT_LOG_LEVELS: LogLevelRule[] = [
  { id: '1', keyword: 'ERROR', colorClass: 'text-red-600 dark:text-red-400', enabled: true },
  { id: '2', keyword: 'FATAL', colorClass: 'text-red-600 dark:text-red-400', enabled: true },
  { id: '3', keyword: 'WARN', colorClass: 'text-amber-600 dark:text-amber-400', enabled: true },
  { id: '4', keyword: 'INFO', colorClass: 'text-emerald-600 dark:text-emerald-400', enabled: true },
  { id: '5', keyword: 'DEBUG', colorClass: 'text-blue-600 dark:text-blue-400', enabled: true },
  { id: '6', keyword: 'TRACE', colorClass: 'text-purple-600 dark:text-purple-400', enabled: true },
];

export const useLogStore = create<LogStore>()(
  persist(
    (set, get) => ({
      tabs: [],
      activeTabId: null,
      searchTerm: "",
      theme: 'dark',
      recentFiles: [],
      highlightRules: [],
      logLevelRules: DEFAULT_LOG_LEVELS,
      isLogColoringEnabled: true,
      
      // UI States Initial Values
      isHighlightModalOpen: false,
      isLogLevelModalOpen: false,

      addTab: async (path: string) => {
        const { tabs, setActiveTab, recentFiles } = get();
        const newRecent = [path, ...recentFiles.filter(p => p !== path)].slice(0, 10);
        set({ recentFiles: newRecent });

        const existing = tabs.find(t => t.path === path);
        if (existing) {
          setActiveTab(existing.id);
          return;
        }

        const newId = uuidv4();
        const name = path.split(/[/\\]/).pop() || path;

        const newTab: LogTab = {
          id: newId,
          path,
          name,
          lines: [],
          isTailing: true,
          isRecording: true,
          autoScroll: true,
          scrollTop: 0,
        };

        set({ tabs: [...tabs, newTab], activeTabId: newId });

        try {
          const lines = await invoke<string[]>("read_logs", { path, count: 5000 });
          set(state => ({
            tabs: state.tabs.map(t => t.id === newId ? { ...t, lines } : t)
          }));
          await invoke("start_tail", { path });
        } catch (e) {
          console.error("Failed to load logs", e);
          set(state => ({
            tabs: state.tabs.map(t => t.id === newId ? { ...t, lines: [`Error loading file: ${e}`] } : t)
          }));
        }
      },

      closeTab: (id: string) => {
        set(state => {
          const newTabs = state.tabs.filter(t => t.id !== id);
          let newActiveId = state.activeTabId;
          
          if (state.activeTabId === id) {
            newActiveId = newTabs.length > 0 ? newTabs[newTabs.length - 1].id : null;
          }
          return { tabs: newTabs, activeTabId: newActiveId };
        });
      },

      setActiveTab: (id: string) => set({ activeTabId: id }),

      updateLog: (path: string, newLines: string[]) => {
        set(state => ({
          tabs: state.tabs.map(t => {
            if (t.path === path && t.isRecording) {
                const updatedLines = [...t.lines, ...newLines];
                if (updatedLines.length > 100000) {
                    return { ...t, lines: updatedLines.slice(-100000) };
                }
                return { ...t, lines: updatedLines };
            }
            return t;
          })
        }));
      },

      truncateLog: (path: string) => {
        set(state => ({
          tabs: state.tabs.map(t => t.path === path ? { ...t, lines: ["--- TRUNCATED ---"] } : t)
        }));
      },

      setAutoScroll: (id: string, auto: boolean) => {
        set(state => ({
          tabs: state.tabs.map(t => t.id === id ? { ...t, autoScroll: auto } : t)
        }));
      },

      setRecording: (id: string, recording: boolean) => {
        set(state => ({
          tabs: state.tabs.map(t => t.id === id ? { ...t, isRecording: recording } : t)
        }));
      },

      setSearchTerm: (term: string) => set({ searchTerm: term }),
      
      clearLogs: (id: string) => {
        set(state => ({
          tabs: state.tabs.map(t => t.id === id ? { ...t, lines: [] } : t)
        }));
      },

      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      
      clearRecentFiles: () => set({ recentFiles: [] }),

      addHighlightRule: (keyword, colorClass) => {
        set(state => ({
          highlightRules: [...state.highlightRules, { id: uuidv4(), keyword, colorClass, enabled: true }]
        }));
      },
      removeHighlightRule: (id) => {
        set(state => ({
          highlightRules: state.highlightRules.filter(r => r.id !== id)
        }));
      },
      toggleHighlightRule: (id) => {
        set(state => ({
          highlightRules: state.highlightRules.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r)
        }));
      },

      addLogLevelRule: (keyword, colorClass) => {
        set(state => ({
          logLevelRules: [...state.logLevelRules, { id: uuidv4(), keyword, colorClass, enabled: true }]
        }));
      },
      removeLogLevelRule: (id) => {
        set(state => ({
          logLevelRules: state.logLevelRules.filter(r => r.id !== id)
        }));
      },
      updateLogLevelRule: (id, colorClass) => {
        set(state => ({
          logLevelRules: state.logLevelRules.map(r => r.id === id ? { ...r, colorClass } : r)
        }));
      },
      toggleLogColoring: () => set(state => ({ isLogColoringEnabled: !state.isLogColoringEnabled })),

      // UI Actions Implementation
      setHighlightModal: (isOpen) => set({ isHighlightModalOpen: isOpen }),
      setLogLevelModal: (isOpen) => set({ isLogLevelModalOpen: isOpen }),
    }),
    {
      name: 'log-viewer-storage',
      partialize: (state) => ({
        theme: state.theme, 
        recentFiles: state.recentFiles,
        highlightRules: state.highlightRules,
        logLevelRules: state.logLevelRules,
        isLogColoringEnabled: state.isLogColoringEnabled
      }),
    }
  )
);
