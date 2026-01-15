import { useState } from "react";
import { useLogStore } from "../store";
import { X, Plus, Trash2, CheckSquare, Square, Palette } from "lucide-react";
import clsx from "clsx";

const COLORS = [
  { label: "Red", value: "text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30" },
  { label: "Green", value: "text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900/30" },
  { label: "Blue", value: "text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30" },
  { label: "Yellow", value: "text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/30" },
  { label: "Purple", value: "text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/30" },
];

export default function HighlightSettings({ onClose }: { onClose: () => void }) {
  const { highlightRules, addHighlightRule, removeHighlightRule, toggleHighlightRule } = useLogStore();
  const [keyword, setKeyword] = useState("");
  const [selectedColor, setSelectedColor] = useState(COLORS[0].value);

  const handleAdd = () => {
    if (keyword.trim()) {
      addHighlightRule(keyword, selectedColor);
      setKeyword("");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onClick={onClose}>
      <div 
        className="bg-white dark:bg-[#252526] w-96 rounded-lg shadow-2xl border border-gray-200 dark:border-[#454545] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-[#454545]">
          <h3 className="font-semibold text-gray-800 dark:text-gray-200">Highlighting Rules</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Add New Rule */}
          <div className="flex flex-col gap-2">
            <input 
              type="text" 
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              placeholder="Enter keyword (e.g. Exception)"
              className="w-full px-3 py-2 bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded text-sm focus:border-blue-500 outline-none text-gray-800 dark:text-gray-200"
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
            />
            <div className="flex gap-2 items-center">
              {COLORS.map((c, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedColor(c.value)}
                  className={clsx(
                    "w-6 h-6 rounded-full border-2 transition-all",
                    c.value.split(' ')[2], // Background class
                    selectedColor === c.value ? "border-gray-600 dark:border-white scale-110" : "border-transparent opacity-70"
                  )}
                  title={c.label}
                />
              ))}

              {/* Custom Color Picker */}
              <label className="relative cursor-pointer group">
                <input 
                  type="color" 
                  className="sr-only"
                  onChange={(e) => setSelectedColor(`bg-[${e.target.value}] text-black dark:text-white`)}
                />
                <div 
                  className={clsx(
                    "w-6 h-6 rounded-full border flex items-center justify-center transition-all bg-gradient-to-br from-pink-500 to-orange-400",
                    selectedColor.startsWith("bg-[#") ? "border-gray-600 dark:border-white scale-110 ring-1 ring-gray-400" : "border-transparent opacity-70 hover:opacity-100"
                  )}
                  title="Custom Color"
                >
                   <Palette size={12} className="text-white drop-shadow-md" />
                </div>
              </label>

              <button 
                onClick={handleAdd}
                disabled={!keyword}
                className="ml-auto bg-blue-600 text-white px-3 py-1 rounded text-xs font-medium hover:bg-blue-500 disabled:opacity-50"
              >
                <Plus size={14} /> Add
              </button>
            </div>
          </div>

          {/* Rules List */}
          <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-1">
            {highlightRules.length === 0 ? (
              <p className="text-center text-gray-400 text-xs py-4">No highlighting rules yet.</p>
            ) : (
              highlightRules.map(rule => (
                <div key={rule.id} className="flex items-center gap-2 p-2 rounded bg-gray-50 dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#3e3e42]">
                  <button onClick={() => toggleHighlightRule(rule.id)} className="text-gray-500 hover:text-blue-500">
                    {rule.enabled ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                  
                  {/* Dynamic Style Preview */}
                  <span 
                     className={clsx("flex-1 text-sm px-2 rounded", rule.enabled && !rule.colorClass.startsWith('bg-[#') ? rule.colorClass : "", !rule.enabled && "text-gray-500 line-through")}
                     style={rule.enabled && rule.colorClass.startsWith('bg-[#') ? { 
                        backgroundColor: rule.colorClass.match(/bg-\[(#[0-9a-fA-F]{6})\]/)?.[1],
                        color: rule.colorClass.includes('text-black') ? 'black' : 'white'
                     } : undefined}
                  >
                    {rule.keyword}
                  </span>

                  <button onClick={() => removeHighlightRule(rule.id)} className="text-gray-400 hover:text-red-500">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}