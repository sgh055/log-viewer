import { useState } from "react";
import { useLogStore } from "../store";
import { X, Plus, Trash2, Palette } from "lucide-react";
import clsx from "clsx";

const PRESET_COLORS = [
  { label: "Red", value: "text-red-600 dark:text-red-400" },
  { label: "Green", value: "text-emerald-600 dark:text-emerald-400" },
  { label: "Blue", value: "text-blue-600 dark:text-blue-400" },
  { label: "Yellow", value: "text-amber-600 dark:text-amber-400" },
  { label: "Purple", value: "text-purple-600 dark:text-purple-400" },
  { label: "Gray", value: "text-gray-500 dark:text-gray-400" },
];

export default function LogLevelSettings({ onClose }: { onClose: () => void }) {
  const { logLevelRules, isLogColoringEnabled, toggleLogColoring, addLogLevelRule, removeLogLevelRule, updateLogLevelRule } = useLogStore();
  const [newKeyword, setNewKeyword] = useState("");
  const [newColor, setNewColor] = useState(PRESET_COLORS[0].value);

  const handleAdd = () => {
    if (newKeyword.trim()) {
      addLogLevelRule(newKeyword.toUpperCase(), newColor);
      setNewKeyword("");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onClick={onClose}>
      <div 
        className="bg-white dark:bg-[#252526] w-[500px] rounded-lg shadow-2xl border border-gray-200 dark:border-[#454545] flex flex-col overflow-hidden max-h-[80vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-[#454545]">
          <h3 className="font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
            <Palette size={18} /> Log Level Colors
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-6 overflow-y-auto custom-scrollbar">
          
          {/* Global Toggle */}
          <div className="flex items-center justify-between bg-gray-50 dark:bg-[#1e1e1e] p-3 rounded border border-gray-200 dark:border-[#3e3e42]">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Enable Log Coloring</span>
            <button 
              onClick={toggleLogColoring}
              className={clsx(
                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-[#1e1e1e]",
                isLogColoringEnabled ? "bg-blue-600" : "bg-gray-200 dark:bg-gray-600"
              )}
            >
              <span className={clsx(
                "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                isLogColoringEnabled ? "translate-x-6" : "translate-x-1"
              )} />
            </button>
          </div>

          {/* Add New Level */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-gray-500 uppercase">Add New Level</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                value={newKeyword}
                onChange={e => setNewKeyword(e.target.value)}
                placeholder="Level (e.g. CRITICAL)"
                className="flex-1 px-3 py-2 bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded text-sm focus:border-blue-500 outline-none text-gray-800 dark:text-gray-200 uppercase"
                onKeyDown={e => e.key === 'Enter' && handleAdd()}
              />
              <select 
                value={newColor}
                onChange={e => setNewColor(e.target.value)}
                className="px-3 py-2 bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded text-sm focus:border-blue-500 outline-none text-gray-800 dark:text-gray-200 shadow-none"
              >
                {PRESET_COLORS.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <button 
                onClick={handleAdd}
                disabled={!newKeyword}
                className="bg-blue-600 text-white px-3 py-1 rounded text-xs font-medium hover:bg-blue-500 disabled:opacity-50 flex items-center gap-1"
              >
                <Plus size={14} /> Add
              </button>
            </div>
          </div>

          {/* Current Levels List */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase mb-2 block">Defined Levels</label>
            <div className="space-y-2">
              {logLevelRules.map(rule => (
                <div key={rule.id} className="flex items-center gap-3 p-2 rounded bg-gray-50 dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#3e3e42]">
                  {/* Preview using dynamic style for custom hex colors */}
                  <span 
                    className={clsx("w-20 font-mono text-sm font-bold text-center", !rule.colorClass.startsWith('text-[#') && rule.colorClass)}
                    style={rule.colorClass.startsWith('text-[#') ? { color: rule.colorClass.match(/text-\[(#[0-9a-fA-F]{6})\]/)?.[1] } : undefined}
                  >
                    {rule.keyword}
                  </span>
                  
                  {/* Color Editor */}
                  <div className="flex-1 flex gap-1 flex-wrap items-center">
                    {PRESET_COLORS.map(c => (
                      <button
                        key={c.value}
                        onClick={() => updateLogLevelRule(rule.id, c.value)}
                        className={clsx(
                          "w-5 h-5 rounded-full border transition-all",
                          c.value.includes('red') ? "bg-red-500" :
                          c.value.includes('green') ? "bg-emerald-500" :
                          c.value.includes('blue') ? "bg-blue-500" :
                          c.value.includes('amber') ? "bg-amber-500" :
                          c.value.includes('purple') ? "bg-purple-500" :
                          "bg-gray-500",
                          rule.colorClass === c.value ? "border-white ring-1 ring-gray-400 scale-110" : "border-transparent opacity-40 hover:opacity-100"
                        )}
                        title={c.label}
                      />
                    ))}
                    
                    {/* Custom Color Picker */}
                    <label className="relative cursor-pointer group">
                      <input 
                        type="color" 
                        className="sr-only"
                        onChange={(e) => updateLogLevelRule(rule.id, `text-[${e.target.value}]`)}
                      />
                      <div 
                        className={clsx(
                          "w-5 h-5 rounded-full border flex items-center justify-center transition-all bg-gradient-to-br from-red-500 via-green-500 to-blue-500",
                          rule.colorClass.startsWith("text-[#") ? "border-white ring-1 ring-gray-400 scale-110" : "border-transparent opacity-40 hover:opacity-100"
                        )}
                        title="Custom Color"
                      >
                         <Plus size={10} className="text-white drop-shadow-md" />
                      </div>
                    </label>

                  </div>

                  <button 
                    onClick={() => removeLogLevelRule(rule.id)} 
                    className="text-gray-400 hover:text-red-500 p-1"
                    title="Delete Rule"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}