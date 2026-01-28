import { useEffect, useRef, useMemo } from "react";
import { Search, X, FileText, ChevronRight } from "lucide-react";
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

// OS Detection for keyboard shortcuts display
const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
const modKey = isMac ? '⌘' : 'Ctrl';

export default function GlobalSearchModal() {
    const inputRef = useRef<HTMLInputElement>(null);
    const {
        tabs, isGlobalSearchOpen, globalSearchTerm,
        setGlobalSearchOpen, setGlobalSearchTerm, setActiveTab
    } = useLogStore();

    useEffect(() => {
        if (isGlobalSearchOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isGlobalSearchOpen]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isGlobalSearchOpen) {
                setGlobalSearchOpen(false);
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isGlobalSearchOpen, setGlobalSearchOpen]);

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
                        lineContent: line.length > 150 ? line.substring(0, 150) + '...' : line
                    });
                }
            });

            if (matches.length > 0) {
                results.push({
                    tabId: tab.id,
                    tabName: tab.name,
                    path: tab.path,
                    matches: matches.slice(0, 20) // Limit to first 20 matches per file
                });
            }
        }

        return results;
    }, [tabs, globalSearchTerm]);

    const totalMatches = searchResults.reduce((sum, r) => sum + r.matches.length, 0);

    const handleResultClick = (tabId: string, lineIndex: number) => {
        setActiveTab(tabId);
        setGlobalSearchOpen(false);

        // Emit a custom event to scroll to line
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('go-to-line', { detail: { lineIndex } }));
        }, 100);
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
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center pt-20 z-50" onClick={() => setGlobalSearchOpen(false)}>
            <div
                className="bg-white dark:bg-[#252526] rounded-lg shadow-2xl w-full max-w-2xl max-h-[70vh] overflow-hidden border border-gray-200 dark:border-[#454545]"
                onClick={e => e.stopPropagation()}
            >
                {/* Search Input */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-[#454545]">
                    <Search size={18} className="text-gray-400" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={globalSearchTerm}
                        onChange={e => setGlobalSearchTerm(e.target.value)}
                        placeholder={`Search across all open files (${tabs.length} files)`}
                        className="flex-1 bg-transparent outline-none text-sm text-gray-800 dark:text-gray-200"
                    />
                    {globalSearchTerm && (
                        <button onClick={() => setGlobalSearchTerm('')} className="text-gray-400 hover:text-gray-600">
                            <X size={16} />
                        </button>
                    )}
                    <kbd className="px-1.5 py-0.5 text-[10px] bg-gray-100 dark:bg-gray-700 rounded text-gray-500">
                        {modKey}+Shift+F
                    </kbd>
                </div>

                {/* Results */}
                <div className="overflow-y-auto max-h-[calc(70vh-60px)]">
                    {globalSearchTerm.length < 2 ? (
                        <div className="text-center py-8 text-gray-400 text-sm">
                            검색어를 2자 이상 입력하세요
                        </div>
                    ) : searchResults.length === 0 ? (
                        <div className="text-center py-8 text-gray-400 text-sm">
                            "{globalSearchTerm}"에 대한 검색 결과가 없습니다
                        </div>
                    ) : (
                        <div className="py-2">
                            <div className="px-4 py-1 text-xs text-gray-500 dark:text-gray-400">
                                {searchResults.length}개 파일에서 {totalMatches}개 결과
                            </div>
                            {searchResults.map(result => (
                                <div key={result.tabId} className="mb-2">
                                    {/* File header */}
                                    <div className="flex items-center gap-2 px-4 py-1.5 bg-gray-50 dark:bg-[#1e1e1e] text-xs font-medium text-gray-700 dark:text-gray-300">
                                        <FileText size={14} className="text-blue-500" />
                                        <span>{result.tabName}</span>
                                        <span className="text-gray-400">({result.matches.length})</span>
                                    </div>
                                    {/* Matches */}
                                    {result.matches.map((match, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => handleResultClick(result.tabId, match.lineIndex)}
                                            className="w-full flex items-start gap-2 px-4 py-1.5 hover:bg-blue-50 dark:hover:bg-[#094771] text-left transition-colors group"
                                        >
                                            <span className="text-[10px] text-gray-400 dark:text-gray-500 w-8 text-right shrink-0 mt-0.5">
                                                {match.lineIndex + 1}
                                            </span>
                                            <span className="text-xs text-gray-600 dark:text-gray-300 font-mono break-all leading-relaxed">
                                                {highlightMatch(match.lineContent, globalSearchTerm)}
                                            </span>
                                            <ChevronRight size={14} className="text-gray-300 opacity-0 group-hover:opacity-100 shrink-0 mt-0.5" />
                                        </button>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
