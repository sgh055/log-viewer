import { useState, useRef, useEffect } from "react";
import { Filter, Check, ChevronDown } from "lucide-react";
import clsx from "clsx";
import { useLogStore, LOG_LEVELS, LogLevel } from "../store";

interface Props {
    tabId: string | null;
}

export default function LogLevelFilter({ tabId }: Props) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const { tabs, toggleLogLevelFilter, setAllLogLevels } = useLogStore();

    // Get current tab's filter
    const activeTab = tabId ? tabs.find(t => t.id === tabId) : null;
    const logLevelFilter = activeTab?.logLevelFilter || [...LOG_LEVELS];

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const getLevelColor = (level: LogLevel) => {
        switch (level) {
            case 'ERROR':
            case 'FATAL':
                return 'text-red-500';
            case 'WARN':
                return 'text-amber-500';
            case 'INFO':
                return 'text-emerald-500';
            case 'DEBUG':
                return 'text-blue-500';
            case 'TRACE':
                return 'text-purple-500';
            default:
                return 'text-gray-500';
        }
    };

    const allSelected = logLevelFilter.length === LOG_LEVELS.length;
    const noneSelected = logLevelFilter.length === 0;
    const buttonLabel = allSelected ? "All" : noneSelected ? "None" : `${logLevelFilter.length} levels`;

    if (!tabId) return null;

    return (
        <div ref={dropdownRef} className="relative">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={clsx(
                    "flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors border",
                    isOpen
                        ? "bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-400"
                        : "border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                )}
            >
                <Filter size={14} />
                <span>{buttonLabel}</span>
                <ChevronDown size={12} className={clsx("transition-transform", isOpen && "rotate-180")} />
            </button>

            {isOpen && (
                <div className="absolute top-full left-0 mt-1 bg-white dark:bg-[#252526] border border-gray-200 dark:border-[#454545] rounded-lg shadow-xl py-1 z-50 min-w-[160px]">
                    {/* Quick select buttons */}
                    <div className="flex gap-1 px-2 py-1 border-b border-gray-200 dark:border-[#454545]">
                        <button
                            onClick={() => setAllLogLevels(tabId, true)}
                            className="px-2 py-0.5 text-[10px] rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600"
                        >
                            All
                        </button>
                        <button
                            onClick={() => setAllLogLevels(tabId, false)}
                            className="px-2 py-0.5 text-[10px] rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600"
                        >
                            None
                        </button>
                    </div>

                    {/* Level checkboxes */}
                    {LOG_LEVELS.map(level => {
                        const isSelected = logLevelFilter.includes(level);
                        return (
                            <button
                                key={level}
                                onClick={() => toggleLogLevelFilter(tabId, level)}
                                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-100 dark:hover:bg-[#3e3e42] transition-colors"
                            >
                                <span className={clsx(
                                    "w-4 h-4 rounded border flex items-center justify-center",
                                    isSelected
                                        ? "bg-blue-500 border-blue-500 text-white"
                                        : "border-gray-400 dark:border-gray-600"
                                )}>
                                    {isSelected && <Check size={10} />}
                                </span>
                                <span className={getLevelColor(level)}>{level}</span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
