import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { invoke } from '@tauri-apps/api/core';
import { persist } from 'zustand/middleware';

export interface LogTab {
  id: string;
  path: string;
  name: string;
  lines: string[];
  isTailing: boolean;
  autoScroll: boolean;
  scrollTop: number;
}

interface LogStore {
  tabs: LogTab[];
  activeTabId: string | null;
  searchTerm: string;
  theme: 'dark' | 'light';
  recentFiles: string[]; // 최근 파일 목록
  
  // Actions
  addTab: (path: string) => Promise<void>;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  updateLog: (path: string, newLines: string[]) => void;
  truncateLog: (path: string) => void;
  setAutoScroll: (id: string, auto: boolean) => void;
  setSearchTerm: (term: string) => void;
  clearLogs: (id: string) => void;
  toggleTheme: () => void;
  clearRecentFiles: () => void;
}

export const useLogStore = create<LogStore>()(
  persist(
    (set, get) => ({
      tabs: [],
      activeTabId: null,
      searchTerm: "",
      theme: 'dark',
      recentFiles: [],

      addTab: async (path: string) => {
        const { tabs, setActiveTab, recentFiles } = get();
        
        // 최근 파일 목록 업데이트 (중복 제거 및 최신순 정렬, 최대 10개)
        const newRecent = [path, ...recentFiles.filter(p => p !== path)].slice(0, 10);
        set({ recentFiles: newRecent }); // 즉시 저장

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
            if (t.path === path) {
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

      setSearchTerm: (term: string) => set({ searchTerm: term }),
      
      clearLogs: (id: string) => {
        set(state => ({
          tabs: state.tabs.map(t => t.id === id ? { ...t, lines: [] } : t)
        }));
      },

      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      
      clearRecentFiles: () => set({ recentFiles: [] }),
    }),
    {
      name: 'log-viewer-storage',
      // theme과 recentFiles만 영구 저장
      partialize: (state) => ({ theme: state.theme, recentFiles: state.recentFiles }),
    }
  )
);
