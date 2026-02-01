// ... imports
import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { invoke } from '@tauri-apps/api/core';
import { persist } from 'zustand/middleware';

export interface SSHConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKeyPath?: string;
  remotePath: string;
}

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

export interface Bookmark {
  lineIndex: number;
  label?: string;
}

export interface LogTab {
  id: string;
  path: string; // For SSH, this will be a URI key
  name: string;
  source: 'local' | 'ssh';
  sshConfig?: SSHConfig;
  lines: string[];
  isTailing: boolean;
  isRecording: boolean;
  autoScroll: boolean;
  scrollTop: number;
  unreadCount: number;
  bookmarks: Bookmark[];
  logLevelFilter: LogLevel[];
}

export type LineSpacing = 'compact' | 'comfortable';

// Default enabled log levels for filtering
export const LOG_LEVELS = ['ERROR', 'FATAL', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as const;
export type LogLevel = typeof LOG_LEVELS[number];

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
  isGoToLineModalOpen: boolean;
  isGlobalSearchOpen: boolean;

  // Search
  isRegexSearch: boolean;
  searchMatchIndex: number;
  globalSearchTerm: string;

  // Display Settings
  lineSpacing: LineSpacing;
  fontSize: number;

  // Actions
  addTab: (path: string) => Promise<void>;
  addSSHTab: (config: SSHConfig) => Promise<void>;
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
  clearUnread: (id: string) => void;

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
  setGoToLineModal: (isOpen: boolean) => void;

  // Search Actions
  toggleRegexSearch: () => void;
  setSearchMatchIndex: (index: number) => void;
  nextSearchMatch: () => void;
  prevSearchMatch: () => void;

  // Display Actions
  setLineSpacing: (spacing: LineSpacing) => void;
  setFontSize: (size: number) => void;

  // Bookmark Actions
  toggleBookmark: (tabId: string, lineIndex: number) => void;
  clearBookmarks: (tabId: string) => void;

  // Log Level Filter Actions (per-tab)
  toggleLogLevelFilter: (tabId: string, level: LogLevel) => void;
  setAllLogLevels: (tabId: string, enabled: boolean) => void;

  // Global Search Actions
  setGlobalSearchOpen: (isOpen: boolean) => void;
  setGlobalSearchTerm: (term: string) => void;

  isSSHModalOpen: boolean;
  setSSHModal: (isOpen: boolean) => void;

  recentSSHConnections: SSHConfig[];
  addRecentSSHConnection: (config: SSHConfig) => void;
  removeRecentSSHConnection: (host: string) => void;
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
      isGoToLineModalOpen: false,
      isGlobalSearchOpen: false,
      isSSHModalOpen: false,

      // Search
      isRegexSearch: false,
      searchMatchIndex: 0,
      globalSearchTerm: '',

      // Display Settings
      lineSpacing: 'comfortable' as LineSpacing,
      fontSize: 12,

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
          source: 'local',
          lines: [],
          isTailing: true,
          isRecording: true,
          autoScroll: true,
          scrollTop: 0,
          unreadCount: 0,
          bookmarks: [],
          logLevelFilter: [...LOG_LEVELS],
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

      addSSHTab: async (config: SSHConfig) => {
        const { tabs, setActiveTab } = get();
        const uri = `ssh://${config.username}@${config.host}:${config.port}${config.remotePath}`;

        const existing = tabs.find(t => t.path === uri);
        if (existing) {
          setActiveTab(existing.id);
          return;
        }

        const newId = uuidv4();
        // Name format: hostname:remoteFile
        const name = `${config.host}:${config.remotePath.split('/').pop()}`;

        const newTab: LogTab = {
          id: newId,
          path: uri,
          name,
          source: 'ssh',
          sshConfig: config,
          lines: [`Connecting to ${config.host}...`],
          isTailing: true,
          isRecording: true,
          autoScroll: true,
          scrollTop: 0,
          unreadCount: 0,
          bookmarks: [],
          logLevelFilter: [...LOG_LEVELS],
        };

        set({ tabs: [...tabs, newTab], activeTabId: newId });

        // Invoke backend SSH tail
        // Map config fields to snake_case for Rust if needed, but Tauri/serde handles camelCase to struct mapping if configured or defaults. 
        // My rust struct has snake_case fields. Tauri usually converts camelCase to snake_case automatically for struct fields in arguments? 
        // Actually, for struct argument, I should check. 
        // Tauri's `rename_all` default is usually relevant.
        // Let's manually map to snake_case object to be safe for the Rust struct.
        const rustConfig = {
          host: config.host,
          port: config.port,
          username: config.username,
          password: config.password || null,
          private_key_path: config.privateKeyPath || null,
        };

        try {
          await invoke("start_ssh_tail", {
            frontendPath: uri,
            config: rustConfig,
            remotePath: config.remotePath
          });
        } catch (e) {
          console.error("Failed to start SSH tail", e);
          set(state => ({
            tabs: state.tabs.map(t => t.id === newId ? { ...t, lines: [`Error starting SSH tail: ${e}`] } : t)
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

      // ... existing code ...
      setActiveTab: (id: string) => set({ activeTabId: id }),

      updateLog: (path: string, newLines: string[]) => {
        set(state => ({
          tabs: state.tabs.map(t => {
            if (t.path === path && t.isRecording) {
              const updatedLines = [...t.lines, ...newLines];
              const isActive = t.id === state.activeTabId;
              const newUnread = isActive ? 0 : t.unreadCount + newLines.length;
              if (updatedLines.length > 100000) {
                return { ...t, lines: updatedLines.slice(-100000), unreadCount: newUnread };
              }
              return { ...t, lines: updatedLines, unreadCount: newUnread };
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
      setGoToLineModal: (isOpen) => set({ isGoToLineModalOpen: isOpen }),

      // Clear Unread
      clearUnread: (id) => {
        set(state => ({
          tabs: state.tabs.map(t => t.id === id ? { ...t, unreadCount: 0 } : t)
        }));
      },

      // Search Actions
      toggleRegexSearch: () => set(state => ({ isRegexSearch: !state.isRegexSearch })),
      setSearchMatchIndex: (index) => set({ searchMatchIndex: index }),
      nextSearchMatch: () => set(state => ({ searchMatchIndex: state.searchMatchIndex + 1 })),
      prevSearchMatch: () => set(state => ({ searchMatchIndex: Math.max(0, state.searchMatchIndex - 1) })),

      // Display Actions
      setLineSpacing: (spacing) => set({ lineSpacing: spacing }),
      setFontSize: (size) => set({ fontSize: Math.min(24, Math.max(10, size)) }),

      // Bookmark Actions
      toggleBookmark: (tabId, lineIndex) => {
        set(state => ({
          tabs: state.tabs.map(t => {
            if (t.id === tabId) {
              const exists = t.bookmarks.some(b => b.lineIndex === lineIndex);
              const newBookmarks = exists
                ? t.bookmarks.filter(b => b.lineIndex !== lineIndex)
                : [...t.bookmarks, { lineIndex }];
              return { ...t, bookmarks: newBookmarks };
            }
            return t;
          })
        }));
      },
      clearBookmarks: (tabId) => {
        set(state => ({
          tabs: state.tabs.map(t => t.id === tabId ? { ...t, bookmarks: [] } : t)
        }));
      },

      // Log Level Filter Actions (per-tab)
      toggleLogLevelFilter: (tabId, level) => {
        set(state => ({
          tabs: state.tabs.map(t => {
            if (t.id === tabId) {
              const exists = t.logLevelFilter.includes(level);
              return {
                ...t,
                logLevelFilter: exists
                  ? t.logLevelFilter.filter(l => l !== level)
                  : [...t.logLevelFilter, level]
              };
            }
            return t;
          })
        }));
      },
      setAllLogLevels: (tabId, enabled) => {
        set(state => ({
          tabs: state.tabs.map(t =>
            t.id === tabId
              ? { ...t, logLevelFilter: enabled ? [...LOG_LEVELS] : [] }
              : t
          )
        }));
      },

      // Global Search Actions
      setGlobalSearchOpen: (isOpen) => set({ isGlobalSearchOpen: isOpen }),
      setGlobalSearchTerm: (term) => set({ globalSearchTerm: term }),

      // SSH Modal Action
      setSSHModal: (isOpen: boolean) => set({ isSSHModalOpen: isOpen }),

      recentSSHConnections: [],
      addRecentSSHConnection: (config) => {
        const { recentSSHConnections } = get();
        // User wants to store the specific file path too.
        // Store unique by host+username+remotePath.

        const newEntry = config;

        const filtered = recentSSHConnections.filter(c =>
          !(c.host === config.host && c.username === config.username && c.remotePath === config.remotePath)
        );

        set({ recentSSHConnections: [newEntry, ...filtered].slice(0, 10) });
      },
      removeRecentSSHConnection: (host) => {
        set(state => ({
          recentSSHConnections: state.recentSSHConnections.filter(c => c.host !== host)
        }));
      },
    }),
    {
      name: 'log-viewer-storage',
      partialize: (state) => ({
        theme: state.theme,
        recentFiles: state.recentFiles,
        recentSSHConnections: state.recentSSHConnections,
        highlightRules: state.highlightRules,
        logLevelRules: state.logLevelRules,
        isLogColoringEnabled: state.isLogColoringEnabled,
        lineSpacing: state.lineSpacing,
        fontSize: state.fontSize
      }),
    }
  )
);

