import { useEffect, useRef, useMemo } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { 
  Search, FileText, Pause, Trash2, ArrowDown,
  FolderOpen, X, Plus, Activity, XCircle
} from "lucide-react";
import clsx from "clsx";
import { useLogStore, LogTab } from "./store";
import MenuBar from "./components/MenuBar";
import "./index.css";

// --- Components ---

const LogViewer = ({ tab, isActive }: { tab: LogTab; isActive: boolean }) => {
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const { searchTerm, setAutoScroll } = useLogStore();
  const isAutoScrolling = useRef(false); // 프로그램에 의한 스크롤인지 체크
  
  const filteredLogs = useMemo(() => {
    if (!searchTerm) return tab.lines;
    const lower = searchTerm.toLowerCase();
    return tab.lines.filter(l => l.toLowerCase().includes(lower));
  }, [tab.lines, searchTerm]);

  // Auto-scroll logic
  useEffect(() => {
    if (isActive && tab.autoScroll && virtuosoRef.current && filteredLogs.length > 0) {
      // 자동 스크롤 플래그 설정 (이벤트 핸들러에서 무시하도록)
      isAutoScrolling.current = true;
      
      const timer = setTimeout(() => {
        virtuosoRef.current?.scrollToIndex({
          index: filteredLogs.length - 1,
          align: "end",
          behavior: "auto"
        });
        // 스크롤 완료 후 플래그 해제 (약간의 여유 시간 둠)
        setTimeout(() => { isAutoScrolling.current = false; }, 500);
      }, 50); // 렌더링 직후 실행을 위한 딜레이

      return () => clearTimeout(timer);
    }
  }, [filteredLogs.length, tab.autoScroll, isActive]);

  const getLogStyle = (line: string) => {
    if (line.includes("ERROR") || line.includes("FATAL")) return "text-red-600 dark:text-red-400 bg-red-500/10 border-l-2 border-red-500";
    if (line.includes("WARN")) return "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-l-2 border-amber-500";
    if (line.includes("INFO")) return "text-emerald-600 dark:text-emerald-400 border-l-2 border-transparent";
    if (line.includes("DEBUG")) return "text-blue-600 dark:text-blue-400 border-l-2 border-transparent";
    return "text-gray-700 dark:text-gray-300 border-l-2 border-transparent";
  };

  return (
    <div className={clsx("h-full w-full", !isActive && "hidden")}>
      {filteredLogs.length === 0 ? (
        <div className="h-full flex items-center justify-center text-gray-500 dark:text-gray-600 text-sm">
           {searchTerm ? "No results found." : "Waiting for logs..."}
        </div>
      ) : (
        <Virtuoso
          ref={virtuosoRef}
          data={filteredLogs}
          followOutput={tab.autoScroll ? "auto" : false} // Virtuoso의 내장 기능 활용 시도
          atBottomStateChange={(atBottom) => {
            // 자동 스크롤 중이 아닐 때만 반응
            if (!isAutoScrolling.current) {
               if (!atBottom) {
                 // 사용자가 위로 올림 -> 끔
                 setAutoScroll(tab.id, false);
               } else {
                 // 사용자가 다시 바닥으로 내림 -> 켬 (선택 사항, 여기서는 켜지 않음)
                 // 만약 바닥에 닿으면 자동으로 다시 Tailing 하길 원하면 여기서 true로 설정
                 // setAutoScroll(tab.id, true);
               }
            }
          }}
          itemContent={(index, line) => (
            <div className={clsx("px-4 py-[1px] font-mono text-[12px] leading-5 hover:bg-black/5 dark:hover:bg-white/5 break-all whitespace-pre-wrap", getLogStyle(line))}>
              <span className="inline-block w-10 text-right mr-3 text-gray-400 dark:text-gray-600 select-none opacity-50">{index + 1}</span>
              {line}
            </div>
          )}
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
    setSearchTerm, clearLogs, setAutoScroll, toggleTheme 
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
            <FileText size={13} className={clsx(tab.id === activeTabId ? "text-blue-500 dark:text-blue-400" : "text-gray-400 dark:text-gray-500")} />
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
               <div className="relative group">
                 <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                 <input 
                   type="text" 
                   value={searchTerm}
                   onChange={(e) => setSearchTerm(e.target.value)}
                   placeholder="Search..."
                   className="bg-white dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] text-sm rounded pl-8 pr-7 py-1 w-64 focus:border-blue-500 dark:focus:border-blue-500 outline-none transition-all placeholder-gray-400 dark:placeholder-gray-600 text-gray-800 dark:text-gray-200"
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

               <span className="text-xs text-gray-500 dark:text-gray-500 ml-2">
                 {activeTab.lines.length.toLocaleString()} lines
               </span>
            </div>

            <div className="flex items-center gap-1">
              <button 
                onClick={() => setAutoScroll(activeTab.id, !activeTab.autoScroll)}
                className={clsx(
                  "flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors border",
                  activeTab.autoScroll 
                    ? "bg-white dark:bg-[#1e1e1e] text-green-600 dark:text-green-400 border-green-200 dark:border-green-900" 
                    : "bg-transparent text-gray-500 dark:text-gray-400 border-transparent hover:bg-gray-200 dark:hover:bg-[#3e3e42]"
                )}
              >
                {activeTab.autoScroll ? <Activity size={14} className="animate-pulse" /> : <Pause size={14} />}
                {activeTab.autoScroll ? "Tailing" : "Paused"}
              </button>
              
              {/* Jump to Bottom Button */}
              <button 
                onClick={() => setAutoScroll(activeTab.id, true)}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500 dark:text-gray-400 transition-colors"
                title="Jump to Bottom (Enable Auto-Scroll)"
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
          {activeTab && <span className="opacity-80 truncate max-w-md">{activeTab.path}</span>}
        </div>
        <div>
           {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
        </div>
      </footer>
    </div>
  );
}

export default App;
