import { useState, useRef, useEffect } from "react";
import { useLogStore } from "../store";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  File, LogOut, Clock, Trash2, Sun, Moon,
  ChevronRight, Layout, Info, Palette, Highlighter, Server
} from "lucide-react";
import clsx from "clsx";

// OS Detection for keyboard shortcuts display
const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
const modKey = isMac ? '⌘' : 'Ctrl';

export default function MenuBar() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const {
    addTab, recentFiles, clearRecentFiles, theme, toggleTheme,
    setLogLevelModal, setHighlightModal, setLineSpacing, setGoToLineModal, setSSHModal
  } = useLogStore();

  // 외부 클릭 시 메뉴 닫기
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleOpenFile = async () => {
    setActiveMenu(null);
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

  const handleExit = async () => {
    await getCurrentWindow().close();
  };

  const MenuItem = ({ label, icon: Icon, onClick, shortcut, danger, subMenu }: any) => (
    <div
      className={clsx(
        "px-4 py-2 flex items-center gap-3 text-xs cursor-pointer min-w-[200px] group relative",
        danger ? "text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" : "text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-[#094771]"
      )}
      onClick={subMenu ? undefined : onClick}
    >
      {Icon && <Icon size={14} className={danger ? "text-red-500" : "text-gray-500 dark:text-gray-400"} />}
      <span className="flex-1">{label}</span>
      {shortcut && <span className="text-gray-400 text-[10px] ml-4">{shortcut}</span>}
      {subMenu && <ChevronRight size={12} className="text-gray-400" />}

      {/* Submenu */}
      {subMenu && (
        <div className="absolute left-full top-0 ml-1 bg-white dark:bg-[#252526] border border-gray-200 dark:border-[#454545] shadow-xl rounded-md hidden group-hover:block min-w-[200px] py-1 z-50">
          {subMenu}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="h-8 bg-gray-100 dark:bg-[#333333] border-b border-gray-200 dark:border-[#1e1e1e] flex items-center px-2 select-none shrink-0 text-xs"
      ref={menuRef}
      onClick={(e) => {
        // Close menu if clicking on empty area (not on a button)
        if ((e.target as HTMLElement).tagName !== 'BUTTON') {
          setActiveMenu(null);
        }
      }}
    >
      {/* App Icon/Logo */}
      <div className="mr-4 font-bold text-blue-600 dark:text-blue-400 flex items-center gap-2">
        <Layout size={16} />
        LogViewer
      </div>

      {/* File Menu */}
      <div className="relative">
        <button
          className={clsx("px-3 py-1 rounded hover:bg-gray-200 dark:hover:bg-[#454545] transition-colors", activeMenu === 'file' && "bg-gray-200 dark:bg-[#454545]")}
          onClick={() => setActiveMenu(activeMenu === 'file' ? null : 'file')}
        >
          File
        </button>
        {activeMenu === 'file' && (
          <div className="absolute top-full left-0 mt-1 bg-white dark:bg-[#252526] border border-gray-200 dark:border-[#454545] shadow-xl rounded-md py-1 z-50 min-w-[220px]">
            <MenuItem label="Open File..." icon={File} shortcut={`${modKey}+O`} onClick={handleOpenFile} />
            <MenuItem label="Connect via SSH..." icon={Server} onClick={() => { setSSHModal(true); setActiveMenu(null); }} />

            <MenuItem label="Open Recent" icon={Clock} subMenu={
              recentFiles.length > 0 ? (
                <>
                  {recentFiles.map((path, i) => (
                    <MenuItem
                      key={i}
                      label={path.split(/[/\\]/).pop()} // 파일명만 표시
                      onClick={() => { addTab(path); setActiveMenu(null); }}
                    />
                  ))}
                  <div className="h-px bg-gray-200 dark:bg-[#454545] my-1"></div>
                  <MenuItem label="Clear Recently Opened" icon={Trash2} onClick={clearRecentFiles} danger />
                </>
              ) : (
                <div className="px-4 py-2 text-gray-400 italic text-xs">No recent files</div>
              )
            } />

            <div className="h-px bg-gray-200 dark:bg-[#454545] my-1"></div>
            <MenuItem label="Exit" icon={LogOut} onClick={handleExit} danger />
          </div>
        )}
      </div>

      {/* View Menu */}
      <div className="relative">
        <button
          className={clsx("px-3 py-1 rounded hover:bg-gray-200 dark:hover:bg-[#454545] transition-colors", activeMenu === 'view' && "bg-gray-200 dark:bg-[#454545]")}
          onClick={() => setActiveMenu(activeMenu === 'view' ? null : 'view')}
        >
          View
        </button>
        {activeMenu === 'view' && (
          <div className="absolute top-full left-0 mt-1 bg-white dark:bg-[#252526] border border-gray-200 dark:border-[#454545] shadow-xl rounded-md py-1 z-50 min-w-[220px]">
            <MenuItem
              label={theme === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
              icon={theme === 'dark' ? Sun : Moon}
              onClick={() => { toggleTheme(); setActiveMenu(null); }}
            />
            <div className="h-px bg-gray-200 dark:bg-[#454545] my-1"></div>

            {/* Line Spacing */}
            <MenuItem
              label="Line Spacing"
              icon={Clock}
              subMenu={
                <>
                  <MenuItem
                    label="Compact"
                    onClick={() => { setLineSpacing('compact'); setActiveMenu(null); }}
                  />
                  <MenuItem
                    label="Comfortable"
                    onClick={() => { setLineSpacing('comfortable'); setActiveMenu(null); }}
                  />
                </>
              }
            />

            {/* Go to Line */}
            <MenuItem
              label="Go to Line..."
              shortcut={`${modKey}+G`}
              onClick={() => { setGoToLineModal(true); setActiveMenu(null); }}
            />

            <div className="h-px bg-gray-200 dark:bg-[#454545] my-1"></div>

            {/* Settings Items */}
            <MenuItem
              label="Log Level Colors..."
              icon={Palette}
              onClick={() => { setLogLevelModal(true); setActiveMenu(null); }}
            />
            <MenuItem
              label="Highlight Rules..."
              icon={Highlighter}
              onClick={() => { setHighlightModal(true); setActiveMenu(null); }}
            />
          </div>
        )}
      </div>

      {/* Help Menu */}
      <div className="relative">
        <button
          className={clsx("px-3 py-1 rounded hover:bg-gray-200 dark:hover:bg-[#454545] transition-colors", activeMenu === 'help' && "bg-gray-200 dark:bg-[#454545]")}
          onClick={() => setActiveMenu(activeMenu === 'help' ? null : 'help')}
        >
          Help
        </button>
        {activeMenu === 'help' && (
          <div className="absolute top-full left-0 mt-1 bg-white dark:bg-[#252526] border border-gray-200 dark:border-[#454545] shadow-xl rounded-md py-1 z-50 min-w-[200px]">
            <MenuItem label="About LogViewer" icon={Info} onClick={() => alert("Log Viewer v1.0\nPowered by Tauri + React")} />
          </div>
        )}
      </div>

    </div>
  );
}