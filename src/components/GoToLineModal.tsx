import { useState, useEffect } from "react";
import { X, ArrowRight } from "lucide-react";

interface GoToLineModalProps {
    onClose: () => void;
    onGoToLine: (lineNumber: number) => void;
    maxLine: number;
}

export default function GoToLineModal({ onClose, onGoToLine, maxLine }: GoToLineModalProps) {
    const [lineNumber, setLineNumber] = useState("");

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose();
            } else if (e.key === "Enter") {
                handleGo();
            }
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [lineNumber]);

    const handleGo = () => {
        const num = parseInt(lineNumber, 10);
        if (num >= 1 && num <= maxLine) {
            onGoToLine(num - 1); // 0-indexed
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center pt-[20vh] z-50" onClick={onClose}>
            <div
                className="bg-white dark:bg-[#252526] border border-gray-300 dark:border-[#454545] rounded-lg shadow-2xl w-[400px] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-[#454545]">
                    <h3 className="text-sm font-medium text-gray-800 dark:text-gray-200">Go to Line</h3>
                    <button
                        onClick={onClose}
                        className="p-1 rounded hover:bg-gray-200 dark:hover:bg-[#3e3e42] text-gray-500"
                    >
                        <X size={14} />
                    </button>
                </div>
                <div className="p-4">
                    <div className="flex items-center gap-2">
                        <input
                            type="number"
                            min={1}
                            max={maxLine}
                            value={lineNumber}
                            onChange={(e) => setLineNumber(e.target.value)}
                            placeholder={`Line number (1 - ${maxLine})`}
                            className="flex-1 bg-white dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded px-3 py-2 text-sm outline-none focus:border-blue-500 text-gray-800 dark:text-gray-200"
                            autoFocus
                        />
                        <button
                            onClick={handleGo}
                            disabled={!lineNumber || parseInt(lineNumber) < 1 || parseInt(lineNumber) > maxLine}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed text-white rounded text-sm font-medium flex items-center gap-1"
                        >
                            Go <ArrowRight size={14} />
                        </button>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                        Press Enter to go, Escape to cancel
                    </p>
                </div>
            </div>
        </div>
    );
}
