import { useRef, useMemo, useEffect, useState } from "react";
import { Search, X, FileText, ChevronRight, ChevronDown } from "lucide-react";
import { useLogStore } from "../store";

interface SearchResult {
    tabId: string;
    tabName: string;
    path: string;
    matches: {
        lineIndex: number;
        lineContent: string;
    }[];
}

export default function GlobalSearchPanel() {
    const inputRef = useRef<HTMLInputElement>(null);
    const {
        tabs, isGlobalSearchOpen, globalSearchTerm,
        setGlobalSearchOpen, setGlobalSearchTerm, setActiveTab,
        setSearchTerm
    } = useLogStore();

    // State to track collapsed tabs
    const [collapsedTabs, setCollapsedTabs] = useState<Set<string>>(new Set());

    // Auto-focus input when panel opens
    useEffect(() => {
        if (isGlobalSearchOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isGlobalSearchOpen]);

    // Reset collapsed state when search term changes
    useEffect(() => {
        setCollapsedTabs(new Set());
    }, [globalSearchTerm]);

    // Search across all tabs
    const searchResults = useMemo<SearchResult[]>(() => {
        if (!globalSearchTerm || globalSearchTerm.length < 2) return [];

        const results: SearchResult[] = [];
        const searchLower = globalSearchTerm.toLowerCase();

        for (const tab of tabs) {
            const matches: { lineIndex: number; lineContent: string }[] = [];

            tab.lines.forEach((line, index) => {
                if (line.toLowerCase().includes(searchLower)) {
                    matches.push({
                        lineIndex: index,
                        lineContent: line.length > 300 ? line.substring(0, 300) + '...' : line
                    });
                }
            });

            if (matches.length > 0) {
                results.push({
                    tabId: tab.id,
                    tabName: tab.name,
                    path: tab.path,
                    matches: matches // Show all matches
                });
            }
        }

        return results;
    }, [tabs, globalSearchTerm]);

    const totalMatches = searchResults.reduce((sum, r) => sum + r.matches.length, 0);

    const handleResultClick = (tabId: string, lineIndex: number) => {
        setActiveTab(tabId);
        setSearchTerm(globalSearchTerm); // Sync global search term to local search for highlighting

        // Emit a custom event to scroll to line
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('go-to-line', { detail: { lineIndex } }));
        }, 50);
    };

    const toggleCollapse = (tabId: string) => {
        setCollapsedTabs(prev => {
            const newSet = new Set(prev);
            if (newSet.has(tabId)) {
                newSet.delete(tabId);
            } else {
                newSet.add(tabId);
            }
            return newSet;
        });
    };

    const highlightMatch = (text: string, searchTerm: string) => {
        const parts = text.split(new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
        return parts.map((part, i) =>
            part.toLowerCase() === searchTerm.toLowerCase()
                ? <mark key={i} className="bg-yellow-300 dark:bg-yellow-600 text-black dark:text-white px-0.5 rounded">{part}</mark>
                : part
        );
    };

    if (!isGlobalSearchOpen) return null;

    return (
        <div className="h-[300px] border-t border-gray-200 dark:border-[#1e1e1e] bg-white dark:bg-[#1e1e1e] flex flex-col shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-10 transition-colors">
            {/* Header */}
            <div className="flex items-center gap-3 px-4 py-2 bg-gray-50 dark:bg-[#252526] border-b border-gray-200 dark:border-[#1e1e1e] shrink-0">
                <div className="flex items-center gap-2 flex-1">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Global Search</span>
                    <div className="h-4 w-px bg-gray-300 dark:bg-gray-600 mx-1"></div>
                    <Search size={14} className="text-gray-400" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={globalSearchTerm}
                        onChange={e => setGlobalSearchTerm(e.target.value)}
                        placeholder="Search all open files..."
                        className="flex-1 bg-transparent outline-none text-sm text-gray-800 dark:text-gray-200 min-w-[200px]"
                    />
                    {globalSearchTerm && (
                        <button onClick={() => setGlobalSearchTerm('')} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                            <X size={14} />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                    {searchResults.length > 0 && (
                        <span>
                            Found <span className="font-bold text-blue-500">{totalMatches}</span> matches in {searchResults.length} files
                        </span>
                    )}
                    <button
                        onClick={() => setGlobalSearchOpen(false)}
                        className="p-1 hover:bg-gray-200 dark:hover:bg-[#3e3e42] rounded text-gray-500 dark:text-gray-400"
                        title="Close Panel (Esc)"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-0 bg-white dark:bg-[#1e1e1e]">
                {globalSearchTerm.length < 2 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 text-sm gap-2">
                        <Search size={24} className="opacity-20" />
                        <p>Type at least 2 characters to search</p>
                    </div>
                ) : searchResults.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 text-sm gap-2">
                        <Search size={24} className="opacity-20" />
                        <p>No results found for "{globalSearchTerm}"</p>
                    </div>
                ) : (
                    <div className="py-2">
                        {searchResults.map(result => {
                            const isCollapsed = collapsedTabs.has(result.tabId);
                            return (
                                <div key={result.tabId} className="mb-1">
                                    {/* File Header */}
                                    <div
                                        className="sticky top-0 z-10 flex items-center gap-1 px-2 py-1.5 bg-gray-100 dark:bg-[#2d2d2d] border-y border-gray-100 dark:border-[#333] text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer hover:bg-gray-200 dark:hover:bg-[#383838] transition-colors"
                                        onClick={() => toggleCollapse(result.tabId)}
                                    >
                                        <div className="p-0.5 text-gray-500">
                                            {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                                        </div>
                                        <FileText size={13} className="text-blue-500" />
                                        <span>{result.tabName}</span>
                                        <span className="text-gray-400 font-normal ml-auto text-[10px]">{result.path}</span>
                                        <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-1.5 rounded-full text-[10px]">
                                            {result.matches.length}
                                        </span>
                                    </div>

                                    {/* Matches */}
                                    {!isCollapsed && (
                                        <div className="mt-0.5">
                                            {result.matches.map((match, idx) => (
                                                <button
                                                    key={`${result.tabId}-${idx}`}
                                                    onClick={() => handleResultClick(result.tabId, match.lineIndex)}
                                                    className="group w-full flex items-baseline gap-3 px-8 py-1 hover:bg-blue-50 dark:hover:bg-[#094771] text-left transition-colors border-l-[3px] border-transparent hover:border-blue-500"
                                                >
                                                    <span className="text-[11px] text-gray-400 dark:text-gray-500 font-mono min-w-[30px] text-right select-none">
                                                        {match.lineIndex + 1}
                                                    </span>
                                                    <span className="text-xs text-gray-600 dark:text-gray-300 font-mono truncate w-full pr-4 leading-relaxed">
                                                        {highlightMatch(match.lineContent, globalSearchTerm)}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
