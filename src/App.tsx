import { useEffect, useRef, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import {
  Search, FileText, Pause, Trash2, ArrowDown,
  FolderOpen, X, Plus, Activity, XCircle, Square, Play, Highlighter, Palette,
  Regex, Type, Minus, Server
} from "lucide-react";
import clsx from "clsx";
import Ansi from "@motionsignaltechnologies/ansi-to-react";
import { useLogStore, LogTab, HighlightRule, LOG_LEVELS } from "./store";
import MenuBar from "./components/MenuBar";
import HighlightSettings from "./components/HighlightSettings";
import LogLevelSettings from "./components/LogLevelSettings";
import GoToLineModal from "./components/GoToLineModal";
import ContextMenu from "./components/ContextMenu";
import LogLevelFilter from "./components/LogLevelFilter";
import GlobalSearchPanel from "./components/GlobalSearchPanel";
import { SSHConnectionModal } from "./components/SSHConnectionModal";
import "./index.css";

// OS Detection for keyboard shortcuts display
const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
const modKey = isMac ? '⌘' : 'Ctrl';

// --- Helper for Highlighting & Coloring ---

const getStyleFromClass = (className: string): React.CSSProperties => {
  const style: React.CSSProperties = {};
  const textMatch = className.match(/text-\[#(.[0-9a-fA-F]{6})\]/);
  if (textMatch) style.color = textMatch[1];
  const bgMatch = className.match(/bg-\[#(.[0-9a-fA-F]{6})\]/);
  if (bgMatch) style.backgroundColor = bgMatch[1];
  return style;
};

// 텍스트에서 키워드를 찾아 하이라이트 처리 + ANSI Parsing + 검색 하이라이트
const highlightText = (
  text: string,
  rules: HighlightRule[],
  searchTerm?: string,
  isSearchHighlight?: boolean
) => {
  // 1. 검색어 하이라이트 (최우선 순위)
  if (isSearchHighlight && searchTerm) {
    const searchRegex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(searchRegex);
    return parts.map((part, i) => {
      if (part.toLowerCase() === searchTerm.toLowerCase()) {
        return (
          <span key={i} className="bg-yellow-300 dark:bg-yellow-600 text-black dark:text-white rounded px-0.5">
            {part}
          </span>
        );
      }
      // 검색어가 아닌 부분은 ANSI 처리 또는 규칙 하이라이트 적용
      // 재귀적으로 호출하지 않고 여기서 바로 처리 (무한 루프 방지 및 단순화)
      if (part.includes('\x1b[') || part.includes('\u001b[')) {
        return <Ansi key={i}>{part}</Ansi>;
      }
      // ANSI가 없으면 규칙 하이라이트 적용 (단, 여기서 또 split하면 복잡해지므로 일단 텍스트로 렌더링하거나 간단히 처리)
      // 정확한 동작을 위해 highlightRules 적용 로직을 분리하는게 좋지만, 
      // 현재 구조상 검색어 하이라이트 모드일때는 검색어만 강조하는게 깔끔할 수 있음.
      // 하지만 규칙 하이라이트도 유지하고 싶다면 아래 로직 사용.
      return <span key={i}>{highlightText(part, rules, undefined, false)}</span>;
    });
  }

  // 2. ANSI 코드가 포함되어 있는지 확인
  if (text.includes('\x1b[') || text.includes('\u001b[')) {
    return <Ansi>{text}</Ansi>;
  }

  // 3. 하이라이트 규칙 적용
  if (!rules || rules.length === 0) return text;
  const activeRules = rules.filter(r => r.enabled);
  if (activeRules.length === 0) return text;

  const pattern = new RegExp(`(${activeRules.map(r => r.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  const parts = text.split(pattern);

  return parts.map((part, i) => {
    const rule = activeRules.find(r => r.keyword === part);
    if (rule) {
      const customStyle = getStyleFromClass(rule.colorClass);
      const isCustom = Object.keys(customStyle).length > 0;

      return (
        <span
          key={i}
          className={clsx("font-bold rounded-sm px-0.5", !isCustom && rule.colorClass)}
          style={isCustom ? customStyle : undefined}
        >
          {part}
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

interface ContextMenuState {
  x: number;
  y: number;
  lineText: string;
  lineIndex: number;
}

interface LogViewerProps {
  tab: LogTab;
  isActive: boolean;
  goToLineIndex: number | null;
  onGoToLineComplete: () => void;
}

const LogViewer = ({ tab, isActive, goToLineIndex, onGoToLineComplete }: LogViewerProps) => {
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const {
    searchTerm, setAutoScroll, highlightRules, logLevelRules, isLogColoringEnabled,
    lineSpacing, fontSize, toggleBookmark, setHighlightModal
  } = useLogStore();
  const isAutoScrolling = useRef(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Apply log level filter (per-tab), then search highlighting (no search filter - always show all)
  const filteredLogs = useMemo(() => {
    // First apply log level filter from tab
    let logs = tab.lines;
    const tabFilter = tab.logLevelFilter;
    if (tabFilter.length < LOG_LEVELS.length) {
      logs = logs.filter(line => {
        // If no filter selected, show nothing
        if (tabFilter.length === 0) return false;
        // Check if any selected log level is in the line
        return tabFilter.some(level => line.includes(level));
      });
    }
    return logs;
  }, [tab.lines, tab.logLevelFilter]);

  // Go to line effect
  useEffect(() => {
    if (goToLineIndex !== null && virtuosoRef.current) {
      virtuosoRef.current.scrollToIndex({
        index: goToLineIndex,
        align: "center",
        behavior: "smooth"
      });
      onGoToLineComplete();
    }
  }, [goToLineIndex, onGoToLineComplete]);

  // Listen for go-to-line events from global search
  useEffect(() => {
    if (!isActive) return;

    const handleGoToLine = (e: CustomEvent<{ lineIndex: number }>) => {
      if (virtuosoRef.current && e.detail?.lineIndex !== undefined) {
        virtuosoRef.current.scrollToIndex({
          index: e.detail.lineIndex,
          align: "center",
          behavior: "smooth"
        });
      }
    };

    window.addEventListener('go-to-line', handleGoToLine as EventListener);
    return () => window.removeEventListener('go-to-line', handleGoToLine as EventListener);
  }, [isActive]);

  useEffect(() => {
    if (isActive && tab.autoScroll && virtuosoRef.current && filteredLogs.length > 0) {
      isAutoScrolling.current = true;
      const timer = setTimeout(() => {
        virtuosoRef.current?.scrollToIndex({
          index: filteredLogs.length - 1,
          align: "end",
          behavior: "auto"
        });
        setTimeout(() => { isAutoScrolling.current = false; }, 500);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [filteredLogs.length, tab.autoScroll, isActive]);

  // Dynamic Log Level Styling
  const getLogStyle = (line: string) => {
    if (!isLogColoringEnabled) {
      return { className: "text-gray-700 dark:text-gray-300 border-l-2 border-transparent", style: {} };
    }

    for (const rule of logLevelRules) {
      if (rule.enabled && line.includes(rule.keyword)) {
        const customStyle = getStyleFromClass(rule.colorClass);
        const isCustom = Object.keys(customStyle).length > 0;

        let baseClasses = "border-l-2 border-transparent";

        if (rule.keyword === 'ERROR' || rule.keyword === 'FATAL' || rule.keyword === 'CRITICAL') {
          baseClasses = "bg-red-500/10 border-l-2 border-red-500";
        }
        if (rule.keyword === 'WARN') {
          baseClasses = "bg-amber-500/10 border-l-2 border-amber-500";
        }

        return {
          className: clsx(baseClasses, !isCustom && rule.colorClass),
          style: isCustom ? customStyle : {}
        };
      }
    }

    return { className: "text-gray-700 dark:text-gray-300 border-l-2 border-transparent", style: {} };
  };

  const handleContextMenu = (e: React.MouseEvent, lineText: string, lineIndex: number) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, lineText, lineIndex });
  };

  const handleCopyLine = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const handleCopyAll = () => {
    navigator.clipboard.writeText(tab.lines.join('\n'));
  };

  const lineSpacingClass = lineSpacing === 'compact' ? 'py-[0px]' : 'py-[2px]';

  return (
    <div className={clsx("h-full w-full", !isActive && "hidden")}>
      {filteredLogs.length === 0 ? (
        <div className="h-full flex items-center justify-center text-gray-500 dark:text-gray-600 text-sm">
          {searchTerm ? (
            <div className="text-center">
              <p>No matches found for "<span className="text-blue-500 font-bold">{searchTerm}</span>"</p>
            </div>
          ) : (
            tab.isRecording ? "Waiting for logs..." : "Monitoring Stopped"
          )}
        </div>
      ) : (
        <Virtuoso
          ref={virtuosoRef}
          data={filteredLogs}
          followOutput={tab.autoScroll ? "auto" : false}
          atBottomStateChange={(atBottom) => {
            if (!isAutoScrolling.current && !atBottom) {
              setAutoScroll(tab.id, false);
            }
          }}
          itemContent={(index, line) => {
            const { className, style } = getLogStyle(line);
            const isBookmarked = tab.bookmarks.some(b => b.lineIndex === index);
            return (
              <div
                className={clsx(
                  `px-4 ${lineSpacingClass} font-mono leading-5 hover:bg-black/5 dark:hover:bg-white/5 break-all whitespace-pre-wrap cursor-pointer group`,
                  className,
                  isBookmarked && "bg-blue-500/10 border-l-blue-500"
                )}
                style={{ ...style, fontSize: `${fontSize}px` }}
                onContextMenu={(e) => handleContextMenu(e, line, index)}
                onClick={() => handleCopyLine(line)}
                title="Click to copy line"
              >
                <span className="inline-block w-10 text-right mr-3 text-gray-400 dark:text-gray-600 select-none opacity-50">{index + 1}</span>
                {isBookmarked && <span className="text-blue-500 mr-1">●</span>}
                {highlightText(line, highlightRules, searchTerm, !!searchTerm)}
              </div>
            );
          }}
          className="h-full w-full custom-scrollbar"
        />
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          lineText={contextMenu.lineText}
          lineIndex={contextMenu.lineIndex}
          isBookmarked={tab.bookmarks.some(b => b.lineIndex === contextMenu.lineIndex)}
          onClose={() => setContextMenu(null)}
          onCopyLine={() => handleCopyLine(contextMenu.lineText)}
          onCopyAll={handleCopyAll}
          onToggleBookmark={() => toggleBookmark(tab.id, contextMenu.lineIndex)}
          onAddHighlight={() => setHighlightModal(true)}
        />
      )}
    </div>
  );
};

function App() {
  const {
    tabs, activeTabId, searchTerm, theme,
    addTab, closeTab, setActiveTab, updateLog, truncateLog,
    setSearchTerm, clearLogs, setAutoScroll, setRecording,
    isHighlightModalOpen, setHighlightModal,
    isLogLevelModalOpen, setLogLevelModal,
    isGoToLineModalOpen, setGoToLineModal,
    isGlobalSearchOpen, setGlobalSearchOpen,
    isRegexSearch, toggleRegexSearch,
    lineSpacing, setLineSpacing, fontSize, setFontSize,
    clearUnread, isSSHModalOpen, setSSHModal, addSSHTab
  } = useLogStore();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [goToLineIndex, setGoToLineIndex] = useState<number | null>(null);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const handleOpenFile = async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [{ name: 'Logs', extensions: ['log', 'txt', 'out', 'err'] }]
      });
      if (selected) {
        if (Array.isArray(selected)) {
          selected.forEach(path => addTab(path));
        } else {
          addTab(selected);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+O: Open file
      if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        handleOpenFile();
      }
      // Ctrl+F: Focus search
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      // Ctrl+W: Close tab
      if ((e.ctrlKey || e.metaKey) && e.key === 'w' && activeTabId) {
        e.preventDefault();
        closeTab(activeTabId);
      }
      // Ctrl+Tab: Next tab
      if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        if (tabs.length > 1 && activeTabId) {
          const currentIndex = tabs.findIndex(t => t.id === activeTabId);
          const nextIndex = (currentIndex + 1) % tabs.length;
          setActiveTab(tabs[nextIndex].id);
        }
      }
      // Ctrl+G: Go to line
      if ((e.ctrlKey || e.metaKey) && e.key === 'g') {
        e.preventDefault();
        setGoToLineModal(true);
      }
      // Ctrl+Shift+F: Global search
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'f') {
        e.preventDefault();
        setGlobalSearchOpen(true);
      }
      // Escape: Clear search or close global search
      if (e.key === 'Escape') {
        if (isGlobalSearchOpen) {
          setGlobalSearchOpen(false);
        } else {
          setSearchTerm('');
          searchInputRef.current?.blur();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeTabId, tabs, closeTab, setActiveTab, setSearchTerm, setGoToLineModal, setGlobalSearchOpen, isGlobalSearchOpen, handleOpenFile]);

  // Tauri Drag and Drop - using native Tauri API
  useEffect(() => {
    const unlisten = getCurrentWindow().onDragDropEvent((event) => {
      if (event.payload.type === 'over') {
        setIsDragOver(true);
      } else if (event.payload.type === 'drop') {
        setIsDragOver(false);
        const paths = event.payload.paths;
        paths.forEach((path: string) => {
          if (path.match(/\.(log|txt|out|err)$/i)) {
            addTab(path);
          }
        });
      } else if (event.payload.type === 'leave') {
        setIsDragOver(false);
      }
    });
    return () => {
      unlisten.then(fn => fn());
    };
  }, [addTab]);

  useEffect(() => {
    const unlistenUpdate = listen<{ path: string; lines: string[] }>("log-update", (event) => {
      updateLog(event.payload.path, event.payload.lines);
    });
    const unlistenTrunc = listen<{ path: string }>("log-truncated", (event) => {
      truncateLog(event.payload.path);
    });
    return () => {
      unlistenUpdate.then(f => f());
      unlistenTrunc.then(f => f());
    };
  }, [updateLog, truncateLog]);

  const activeTab = tabs.find(t => t.id === activeTabId);

  const handleTabClick = (tabId: string) => {
    setActiveTab(tabId);
    clearUnread(tabId);
  };

  const handleGoToLine = (lineIndex: number) => {
    setGoToLineIndex(lineIndex);
  };

  // Count matches for display
  const matchCount = useMemo(() => {
    if (!searchTerm || !activeTab) return 0;
    try {
      if (isRegexSearch) {
        const regex = new RegExp(searchTerm, 'i');
        return activeTab.lines.filter(l => regex.test(l)).length;
      }
      const lower = searchTerm.toLowerCase();
      return activeTab.lines.filter(l => l.toLowerCase().includes(lower)).length;
    } catch {
      return 0;
    }
  }, [activeTab?.lines, searchTerm, isRegexSearch]);

  return (
    <div
      className={clsx(
        "flex flex-col h-screen bg-white dark:bg-[#1e1e1e] text-gray-800 dark:text-[#cccccc] transition-colors duration-200 overflow-hidden",
        isDragOver && "ring-4 ring-inset ring-blue-500"
      )}
    >

      <MenuBar />

      {/* Drag Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 bg-blue-500/20 flex items-center justify-center z-40 pointer-events-none">
          <div className="bg-white dark:bg-[#252526] rounded-xl p-8 shadow-2xl border-2 border-dashed border-blue-500">
            <FolderOpen size={48} className="mx-auto text-blue-500 mb-4" />
            <p className="text-lg font-medium">Drop log files here to open</p>
          </div>
        </div>
      )}

      {/* Tab Bar */}
      <div className="flex items-center bg-gray-100 dark:bg-[#252526] h-9 overflow-x-auto no-scrollbar border-b border-gray-200 dark:border-[#1e1e1e]">
        {tabs.map(tab => (
          <div
            key={tab.id}
            onClick={() => handleTabClick(tab.id)}
            onContextMenu={(e) => e.preventDefault()}
            className={clsx(
              "flex items-center gap-2 px-3 h-full min-w-[120px] max-w-[200px] text-xs cursor-pointer border-r border-gray-200 dark:border-[#1e1e1e] select-none group transition-colors",
              tab.id === activeTabId
                ? "bg-white dark:bg-[#1e1e1e] text-blue-600 dark:text-white border-t-2 border-t-blue-500"
                : "bg-gray-100 dark:bg-[#2d2d2d] text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#2a2d2e]"
            )}
          >
            <div className="relative">
              <FileText size={13} className={clsx(tab.id === activeTabId ? "text-blue-500 dark:text-blue-400" : "text-gray-400 dark:text-gray-500")} />
              {!tab.isRecording && (
                <div className="absolute -right-1 -bottom-1 w-2 h-2 bg-red-500 rounded-full border border-white dark:border-[#252526]" title="Stopped"></div>
              )}
            </div>
            <span className="truncate flex-1" title={tab.path}>{tab.name}</span>
            {/* Unread Badge */}
            {tab.unreadCount > 0 && tab.id !== activeTabId && (
              <span className="bg-blue-500 text-white text-[10px] px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                {tab.unreadCount > 99 ? '99+' : tab.unreadCount}
              </span>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); closeTab(tab.id); }}
              className="p-0.5 rounded-sm hover:bg-black/10 dark:hover:bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity text-gray-500 dark:text-gray-300"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          onClick={handleOpenFile}
          className="px-3 h-full hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 flex items-center justify-center transition-colors"
          title="Open Log File (Ctrl+O)"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Toolbar */}
      <div className="h-10 bg-gray-50 dark:bg-[#333333] flex items-center px-4 gap-4 border-b border-gray-200 dark:border-[#1e1e1e] shrink-0 transition-colors">
        {activeTab ? (
          <>
            <div className="flex-1 flex items-center gap-2">
              {/* Log Level Filter */}
              <LogLevelFilter tabId={activeTabId} />

              {/* Search */}
              <div className="relative group flex-1 max-w-md">
                <Search className={clsx("absolute left-2 top-1/2 -translate-y-1/2", searchTerm ? "text-blue-500" : "text-gray-400")} size={14} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search logs... (Ctrl+F)"
                  className={clsx(
                    "bg-white dark:bg-[#1e1e1e] border text-sm rounded pl-8 pr-16 py-1 w-full outline-none transition-all text-gray-800 dark:text-gray-200",
                    searchTerm ? "border-blue-500 ring-1 ring-blue-500/30" : "border-gray-300 dark:border-[#3e3e42] focus:border-blue-500 dark:focus:border-blue-500"
                  )}
                />
                {/* Search controls */}
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <button
                    onClick={toggleRegexSearch}
                    className={clsx(
                      "p-1 rounded text-xs transition-colors",
                      isRegexSearch ? "bg-blue-500 text-white" : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    )}
                    title="Use Regular Expression"
                  >
                    <Regex size={12} />
                  </button>
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm("")}
                      className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    >
                      <XCircle size={14} fill="currentColor" className="opacity-50 hover:opacity-100" />
                    </button>
                  )}
                </div>
              </div>

              {/* Global Search Button */}
              <button
                onClick={() => setGlobalSearchOpen(true)}
                className="flex items-center gap-1.5 px-2 py-1 rounded text-xs border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                title={`Global Search (${modKey}+Shift+F)`}
              >
                <Search size={12} />
                <span className="hidden sm:inline">Global</span>
              </button>

              {/* Match count & Line count */}
              <div className="text-xs text-gray-500 dark:text-gray-500 ml-2 whitespace-nowrap flex items-center gap-2">
                {searchTerm && (
                  <span className={clsx(matchCount > 0 ? "text-blue-500" : "text-red-500")}>
                    {matchCount} matches
                  </span>
                )}
                <span>{activeTab.lines.length.toLocaleString()} lines</span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Font Size Controls */}
              <div className="flex items-center gap-0.5 mr-2">
                <button
                  onClick={() => setFontSize(fontSize - 1)}
                  className="p-1 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 transition-colors"
                  title="Decrease Font Size"
                >
                  <Minus size={12} />
                </button>
                <span className="text-xs text-gray-500 w-5 text-center">{fontSize}</span>
                <button
                  onClick={() => setFontSize(fontSize + 1)}
                  className="p-1 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 transition-colors"
                  title="Increase Font Size"
                >
                  <Plus size={12} />
                </button>
              </div>

              {/* Line Spacing Toggle */}
              <button
                onClick={() => setLineSpacing(lineSpacing === 'compact' ? 'comfortable' : 'compact')}
                className={clsx(
                  "p-1.5 rounded transition-colors text-xs",
                  lineSpacing === 'compact'
                    ? "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400"
                    : "hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400"
                )}
                title={`Line Spacing: ${lineSpacing}`}
              >
                <Type size={14} />
              </button>

              <button
                onClick={() => setHighlightModal(true)}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 hover:text-yellow-600 dark:hover:text-yellow-400 transition-colors"
                title="Highlight Keywords"
              >
                <Highlighter size={16} />
              </button>

              <button
                onClick={() => setLogLevelModal(true)}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors mr-2"
                title="Log Level Colors"
              >
                <Palette size={16} />
              </button>

              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-2"></div>

              <button
                onClick={() => setRecording(activeTab.id, !activeTab.isRecording)}
                className={clsx(
                  "flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors border mr-2",
                  activeTab.isRecording
                    ? "bg-transparent text-gray-500 dark:text-gray-400 border-transparent hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                    : "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900"
                )}
                title={activeTab.isRecording ? "Stop Monitoring" : "Resume Monitoring"}
              >
                {activeTab.isRecording ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                {activeTab.isRecording ? "Stop" : "Resume"}
              </button>

              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-2"></div>

              <button
                onClick={() => setAutoScroll(activeTab.id, !activeTab.autoScroll)}
                disabled={!activeTab.isRecording}
                className={clsx(
                  "flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors border",
                  !activeTab.isRecording
                    ? "opacity-50 cursor-not-allowed text-gray-400 border-transparent"
                    : activeTab.autoScroll
                      ? "bg-white dark:bg-[#1e1e1e] text-green-600 dark:text-green-400 border-green-200 dark:border-green-900"
                      : "bg-transparent text-gray-500 dark:text-gray-400 border-transparent hover:bg-gray-200 dark:hover:bg-[#3e3e42]"
                )}
                title="Toggle Auto-Scroll"
              >
                {activeTab.autoScroll ? <Activity size={14} className="animate-pulse" /> : <Pause size={14} />}
                {activeTab.autoScroll ? "Tailing" : "Paused"}
              </button>

              <button
                onClick={() => setAutoScroll(activeTab.id, true)}
                disabled={!activeTab.isRecording}
                className={clsx(
                  "p-1.5 rounded transition-colors",
                  !activeTab.isRecording ? "opacity-50 cursor-not-allowed text-gray-400" : "hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400"
                )}
                title="Jump to Bottom"
              >
                <ArrowDown size={16} />
              </button>

              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-2"></div>

              <button
                onClick={() => clearLogs(activeTab.id)}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                title="Clear View"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </>
        ) : (
          <div className="text-sm text-gray-400 dark:text-gray-500">No file selected</div>
        )}
      </div>

      <main className="flex-1 relative bg-white dark:bg-[#1e1e1e] transition-colors flex flex-col min-h-0">
        <div className="flex-1 relative min-h-0">
          {tabs.length > 0 ? (
            tabs.map(tab => (
              <LogViewer
                key={tab.id}
                tab={tab}
                isActive={tab.id === activeTabId}
                goToLineIndex={tab.id === activeTabId ? goToLineIndex : null}
                onGoToLineComplete={() => setGoToLineIndex(null)}
              />
            ))
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-gray-500 gap-4 transition-colors">
              <div className="w-20 h-20 rounded-full bg-gray-100 dark:bg-[#252526] flex items-center justify-center shadow-inner">
                <FolderOpen size={40} className="opacity-50" />
              </div>
              <p className="text-sm">Open a log file to start monitoring</p>
              <p className="text-xs text-gray-400">or drag and drop files here</p>
              <div className="flex gap-3">
                <button
                  onClick={handleOpenFile}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded text-sm font-medium transition-colors shadow-lg flex items-center gap-2"
                >
                  <FolderOpen size={16} />
                  Open File
                </button>
                <button
                  onClick={() => setSSHModal(true)}
                  className="bg-gray-800 hover:bg-gray-700 text-white px-4 py-2 rounded text-sm font-medium transition-colors shadow-lg flex items-center gap-2"
                >
                  <Server size={16} />
                  Connect via SSH
                </button>
              </div>
              <div className="mt-4 text-xs text-gray-400 space-y-1">
                <p><kbd className="px-1.5 py-0.5 bg-gray-200 dark:bg-gray-700 rounded">{modKey}+O</kbd> Open file</p>
                <p><kbd className="px-1.5 py-0.5 bg-gray-200 dark:bg-gray-700 rounded">{modKey}+F</kbd> Search</p>
                <p><kbd className="px-1.5 py-0.5 bg-gray-200 dark:bg-gray-700 rounded">{modKey}+G</kbd> Go to line</p>
              </div>
            </div>
          )}
        </div>

        {/* Global Search Panel (Persistent at bottom) */}
        <GlobalSearchPanel />
      </main>

      <footer className="h-6 bg-[#007acc] text-white flex items-center px-3 text-[11px] justify-between select-none transition-colors shrink-0 z-20">
        <div className="flex items-center gap-4">
          <span>Log Viewer</span>
          {activeTab && (
            <div className="flex items-center gap-2 opacity-80 max-w-md truncate">
              {activeTab.path}
              {!activeTab.isRecording && <span className="text-red-300 font-bold px-1 rounded bg-red-900/50">[STOPPED]</span>}
            </div>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span>Font: {fontSize}px</span>
          <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
        </div>
      </footer>

      {/* Global Modals - Controlled by Store */}
      {
        isHighlightModalOpen && (
          <HighlightSettings onClose={() => setHighlightModal(false)} />
        )
      }
      {
        isLogLevelModalOpen && (
          <LogLevelSettings onClose={() => setLogLevelModal(false)} />
        )
      }
      {
        isGoToLineModalOpen && activeTab && (
          <GoToLineModal
            onClose={() => setGoToLineModal(false)}
            onGoToLine={handleGoToLine}
            maxLine={activeTab.lines.length}
          />
        )
      }
      <SSHConnectionModal
        isOpen={isSSHModalOpen}
        onClose={() => setSSHModal(false)}
        onConnect={addSSHTab}
      />
    </div >
  );
}

export default App;
