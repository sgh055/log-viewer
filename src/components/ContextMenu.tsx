import { useEffect, useRef } from "react";
import { Copy, Bookmark, Highlighter, Clipboard } from "lucide-react";
import clsx from "clsx";

interface ContextMenuProps {
    x: number;
    y: number;
    lineText: string;
    lineIndex: number;
    isBookmarked: boolean;
    onClose: () => void;
    onCopyLine: () => void;
    onCopyAll: () => void;
    onToggleBookmark: () => void;
    onAddHighlight: () => void;
}

export default function ContextMenu({
    x,
    y,
    // lineText and lineIndex kept in interface for future use
    isBookmarked,
    onClose,
    onCopyLine,
    onCopyAll,
    onToggleBookmark,
    onAddHighlight,
}: ContextMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                onClose();
            }
        };
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleEscape);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleEscape);
        };
    }, [onClose]);

    // Adjust position to keep menu in viewport
    const adjustedX = Math.min(x, window.innerWidth - 200);
    const adjustedY = Math.min(y, window.innerHeight - 180);

    const MenuItem = ({ icon: Icon, label, onClick, danger }: { icon: any; label: string; onClick: () => void; danger?: boolean }) => (
        <button
            onClick={() => {
                onClick();
                onClose();
            }}
            className={clsx(
                "w-full flex items-center gap-3 px-3 py-2 text-xs text-left transition-colors",
                danger
                    ? "text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                    : "text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-[#094771]"
            )}
        >
            <Icon size={14} className={danger ? "text-red-500" : "text-gray-400"} />
            {label}
        </button>
    );

    return (
        <div
            ref={menuRef}
            className="fixed bg-white dark:bg-[#252526] border border-gray-200 dark:border-[#454545] rounded-lg shadow-xl py-1 z-50 min-w-[180px]"
            style={{ left: adjustedX, top: adjustedY }}
        >
            <MenuItem icon={Copy} label="Copy Line" onClick={onCopyLine} />
            <MenuItem icon={Clipboard} label="Copy All Logs" onClick={onCopyAll} />
            <div className="h-px bg-gray-200 dark:bg-[#454545] my-1" />
            <MenuItem
                icon={Bookmark}
                label={isBookmarked ? "Remove Bookmark" : "Add Bookmark"}
                onClick={onToggleBookmark}
            />
            <MenuItem icon={Highlighter} label="Add Highlight Rule" onClick={onAddHighlight} />
        </div>
    );
}
