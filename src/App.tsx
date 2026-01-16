import { useEffect, useRef, useMemo } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { 
  Search, FileText, Pause, Trash2, ArrowDown,
  FolderOpen, X, Plus, Activity, XCircle, Square, Play, Highlighter, Palette
} from "lucide-react";
import clsx from "clsx";
import Ansi from "ansi-to-react"; 
import { useLogStore, LogTab, HighlightRule } from "./store";
import MenuBar from "./components/MenuBar";
import HighlightSettings from "./components/HighlightSettings";
import LogLevelSettings from "./components/LogLevelSettings";
import "./index.css";

// --- Helper for Highlighting & Coloring ---

const getStyleFromClass = (className: string): React.CSSProperties => {
  const style: React.CSSProperties = {};
  const textMatch = className.match(/text-\[#(.[0-9a-fA-F]{6})\]/); 
  if (textMatch) style.color = textMatch[1];
  const bgMatch = className.match(/bg-\[#(.[0-9a-fA-F]{6})\]/); 
  if (bgMatch) style.backgroundColor = bgMatch[1];
  return style;
};

// 텍스트에서 키워드를 찾아 하이라이트 처리 + ANSI Parsing
const highlightText = (text: string, rules: HighlightRule[]) => {
  // 1. ANSI 코드가 포함되어 있는지 확인 (간단한 체크)
  if (text.includes('\x1b[') || text.includes('\u001b[')) {
    return <Ansi>{text}</Ansi>;
  }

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

const LogViewer = ({ tab, isActive }: { tab: LogTab; isActive: boolean }) => {
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const { searchTerm, setAutoScroll, highlightRules, logLevelRules, isLogColoringEnabled } = useLogStore();
  const isAutoScrolling = useRef(false);
  
  const filteredLogs = useMemo(() => {
    if (!searchTerm) return tab.lines;
    const lower = searchTerm.toLowerCase();
    return tab.lines.filter(l => l.toLowerCase().includes(lower));
  }, [tab.lines, searchTerm]);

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
            return (
              <div 
                className={clsx("px-4 py-[1px] font-mono text-[12px] leading-5 hover:bg-black/5 dark:hover:bg-white/5 break-all whitespace-pre-wrap", className)}
                style={style}
              >
                <span className="inline-block w-10 text-right mr-3 text-gray-400 dark:text-gray-600 select-none opacity-50">{index + 1}</span>
                {highlightText(line, highlightRules)}
              </div>
            );
          }}
          className="h-full w-full custom-scrollbar"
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
    isLogLevelModalOpen, setLogLevelModal
  } = useLogStore();

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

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
  }, []);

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

  const activeTab = tabs.find(t => t.id === activeTabId);

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-[#1e1e1e] text-gray-800 dark:text-[#cccccc] transition-colors duration-200 overflow-hidden">
      
      <MenuBar />

      {/* Tab Bar */}
      <div className="flex items-center bg-gray-100 dark:bg-[#252526] h-9 overflow-x-auto no-scrollbar border-b border-gray-200 dark:border-[#1e1e1e]">
        {tabs.map(tab => (
          <div 
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={clsx(
              "flex items-center gap-2 px-3 h-full min-w-[120px] max-w-[200px] text-xs cursor-pointer border-r border-gray-200 dark:border-[#1e1e1e] select-none group transition-colors",
              tab.id === activeTabId 
                ? "bg-white dark:bg-[#1e1e1e] text-blue-600 dark:text-white border-t-2 border-t-blue-500" 
                : "bg-gray-100 dark:bg-[#2d2d2d] text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#2a2d2e]"
            )}
          >
            <div className="relative">
               <FileText size={13} className={clsx(tab.id === activeTabId ? "text-blue-500 dark:text-blue-400" : "text-gray-400 dark:text-gray-500")}/>
               {!tab.isRecording && (
                 <div className="absolute -right-1 -bottom-1 w-2 h-2 bg-red-500 rounded-full border border-white dark:border-[#252526]" title="Stopped"></div>
               )}
            </div>
            <span className="truncate flex-1" title={tab.path}>{tab.name}</span>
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
          title="Open Log File"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Toolbar */}
      <div className="h-10 bg-gray-50 dark:bg-[#333333] flex items-center px-4 gap-4 border-b border-gray-200 dark:border-[#1e1e1e] shrink-0 transition-colors">
        {activeTab ? (
          <>
            <div className="flex-1 flex items-center gap-2">
               {/* Search */}
               <div className="relative group flex-1 max-w-md">
                 <Search className={clsx("absolute left-2 top-1/2 -translate-y-1/2", searchTerm ? "text-blue-500" : "text-gray-400")} size={14} />
                 <input 
                   type="text" 
                   value={searchTerm}
                   onChange={(e) => setSearchTerm(e.target.value)}
                   placeholder="Filter logs..."
                   className={clsx(
                     "bg-white dark:bg-[#1e1e1e] border text-sm rounded pl-8 pr-7 py-1 w-full outline-none transition-all text-gray-800 dark:text-gray-200",
                     searchTerm ? "border-blue-500 ring-1 ring-blue-500/30" : "border-gray-300 dark:border-[#3e3e42] focus:border-blue-500 dark:focus:border-blue-500"
                   )}
                 />
                 {searchTerm && (
                   <button 
                     onClick={() => setSearchTerm("")}
                     className="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                   >
                     <XCircle size={14} fill="currentColor" className="opacity-50 hover:opacity-100" />
                   </button>
                 )}
               </div>

               <span className="text-xs text-gray-500 dark:text-gray-500 ml-2 whitespace-nowrap">
                 {activeTab.lines.length.toLocaleString()} lines
               </span>
            </div>

            <div className="flex items-center gap-1">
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

      <main className="flex-1 relative bg-white dark:bg-[#1e1e1e] transition-colors">
        {tabs.length > 0 ? (
          tabs.map(tab => (
            <LogViewer key={tab.id} tab={tab} isActive={tab.id === activeTabId} />
          ))
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-gray-500 gap-4 transition-colors">
            <div className="w-20 h-20 rounded-full bg-gray-100 dark:bg-[#252526] flex items-center justify-center shadow-inner">
               <FolderOpen size={40} className="opacity-50" />
            </div>
            <p className="text-sm">Open a log file to start monitoring</p>
            <button 
              onClick={handleOpenFile}
              className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded text-sm font-medium transition-colors shadow-lg"
            >
              Open File
            </button>
          </div>
        )}
      </main>

      <footer className="h-6 bg-[#007acc] text-white flex items-center px-3 text-[11px] justify-between select-none transition-colors">
        <div className="flex items-center gap-4">
          <span>Gemini Log Viewer</span>
          {activeTab && (
            <div className="flex items-center gap-2 opacity-80 max-w-md truncate">
              {activeTab.path}
              {!activeTab.isRecording && <span className="text-red-300 font-bold px-1 rounded bg-red-900/50">[STOPPED]</span>}
            </div>
          )}
        </div>
        <div>
           {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
        </div>
      </footer>

      {/* Global Modals - Controlled by Store */}
      {isHighlightModalOpen && (
        <HighlightSettings onClose={() => setHighlightModal(false)} />
      )}
      {isLogLevelModalOpen && (
        <LogLevelSettings onClose={() => setLogLevelModal(false)} />
      )}
    </div>
  );
}

export default App;
