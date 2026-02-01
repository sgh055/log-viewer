import { useState, useEffect } from 'react';
import { X, Server, Key, ArrowRight, Folder, File as FileIcon, Loader2, Home, ChevronLeft, ArrowUp, History, Trash2, Clock } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { SSHConfig, useLogStore } from '../store';
import clsx from 'clsx';
import { open } from '@tauri-apps/plugin-dialog';

interface SSHConnectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConnect: (config: SSHConfig) => void;
}

interface SSHFileEntry {
    name: string;
    is_dir: boolean;
    path: string;
}

export function SSHConnectionModal({ isOpen, onClose, onConnect }: SSHConnectionModalProps) {
    const { recentSSHConnections, addRecentSSHConnection, removeRecentSSHConnection } = useLogStore();
    const [step, setStep] = useState<'connect' | 'browse'>('connect');

    // Connection Config
    const [host, setHost] = useState('localhost');
    const [port, setPort] = useState('22');
    const [username, setUsername] = useState('root');
    const [authMethod, setAuthMethod] = useState<'password' | 'privateKey'>('password');
    const [password, setPassword] = useState('');
    const [privateKeyPath, setPrivateKeyPath] = useState('');

    // Browser State
    const [currentPath, setCurrentPath] = useState<string>('');
    const [fileList, setFileList] = useState<SSHFileEntry[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedFile, setSelectedFile] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setError(null);
            setStep('connect'); // Reset to start
        }
    }, [isOpen]);

    const getBaseConfig = () => ({
        host,
        port: parseInt(port, 10),
        username,
        password: authMethod === 'password' ? password : undefined,
        privateKeyPath: authMethod === 'privateKey' ? privateKeyPath : undefined,
        remotePath: '',
    });

    const handleConnectAndList = async (path: string = '.') => {
        setIsLoading(true);
        setError(null);
        try {
            const config = getBaseConfig();

            // Save successful connection attempt to recent list
            // We want to save it *before* we potentially fail listing if auth worked, 
            // but actually we only want to save if auth worked. 
            // Let's safe after successful listing to imply auth worked.

            const rustConfig = {
                host: config.host,
                port: config.port,
                username: config.username,
                password: config.password || null,
                private_key_path: config.privateKeyPath || null,
            };

            const entries = await invoke<SSHFileEntry[]>('list_ssh_directory', {
                config: rustConfig,
                path
            });

            // If successful, add to recent (only if it's a new host/connection we haven't seen, or maybe we don't save just browsing state?)
            // User specifically asked for "file log" history.
            // Maybe we ONLY save when opening a file?
            // "SSH Connection History" usually implies connection details.
            // But now we want file too.
            // If I remove this, then just "Listing" won't save the host.
            // That might be annoying if I just want to browse.
            // Let's keep it.
            addRecentSSHConnection(config);

            setFileList(entries);

            if (step === 'connect') {
                setStep('browse');
                if (path === '.') setCurrentPath('~');
                else setCurrentPath(path);
            } else {
                setCurrentPath(path);
            }
            setSelectedFile(null);
        } catch (e) {
            setError(typeof e === 'string' ? e : String(e));
        } finally {
            setIsLoading(false);
        }
    };

    const handleNavigate = (path: string) => {
        handleConnectAndList(path);
    };

    const handleOpenSelected = () => {
        if (!selectedFile) return;
        const finalConfig = {
            ...getBaseConfig(),
            remotePath: selectedFile
        };

        addRecentSSHConnection(finalConfig);
        onConnect(finalConfig);
        onClose();
    };

    const handleSelectKeyFile = async () => {
        try {
            const selected = await open({
                multiple: false,
                directory: false,
            });
            if (selected && typeof selected === 'string') {
                setPrivateKeyPath(selected);
            }
        } catch (err) {
            console.error("Failed to select key file", err);
        }
    };

    const loadRecentConnection = (conn: SSHConfig) => {
        setHost(conn.host);
        setPort(conn.port.toString());
        setUsername(conn.username);
        if (conn.privateKeyPath) {
            setAuthMethod('privateKey');
            setPrivateKeyPath(conn.privateKeyPath);
        } else {
            setAuthMethod('password');
            // Password might not be saved or we might not want to autofill it for security?
            // The store persists it currently. 
            setPassword(conn.password || '');
        }

        // If parsing a connection with a path, we might want to connect directly?
        if (conn.remotePath) {
            // We can autofill and maybe connect if user wants.
            // But for now, let's just populate.
            // Wait, user said "바로 파일 로그를 볼수 있도록 해줘" (make it so I can see the file log immediately).
            // So if there is a remotePath, we should trigger onConnect immediately.

            // We need to ensure state is set, then trigger.
            // But set state is async. 
            // Better to just call onConnect directly with the config object.
            onConnect(conn);
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-[#252526] rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh]">

                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-[#3e3e42]">
                    {step === 'browse' ? (
                        <div className="flex items-center gap-2">
                            <button onClick={() => setStep('connect')} className="p-1 hover:bg-gray-100 dark:hover:bg-[#333] rounded">
                                <ChevronLeft size={20} className="text-gray-500" />
                            </button>
                            <h2 className="text-lg font-semibold flex items-center gap-2">
                                <Folder size={20} className="text-blue-500" />
                                File Browser
                            </h2>
                        </div>
                    ) : (
                        <h2 className="text-lg font-semibold flex items-center gap-2">
                            <Server size={20} className="text-blue-500" />
                            Connect via SSH
                        </h2>
                    )}
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex flex-1 overflow-hidden">
                    {/* Recent Connections Sidebar (Only in connect step) */}
                    {step === 'connect' && recentSSHConnections.length > 0 && (
                        <div className="w-1/3 border-r border-gray-200 dark:border-[#3e3e42] bg-gray-50 dark:bg-[#1e1e1e] flex flex-col">
                            <div className="p-3 text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                                <History size={14} />
                                Recent
                            </div>
                            <div className="flex-1 overflow-y-auto">
                                {recentSSHConnections.map((conn, idx) => (
                                    <div
                                        key={idx}
                                        className="group flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-white dark:hover:bg-[#252526] border-b border-gray-100 dark:border-[#2d2d2d] transition-colors"
                                        onClick={() => loadRecentConnection(conn)}
                                    >
                                        <div className="flex flex-col overflow-hidden">
                                            <span className="font-medium text-sm text-gray-700 dark:text-gray-200 break-all">
                                                {conn.username}@{conn.host}
                                                {conn.remotePath && <span className="text-blue-500 font-normal ml-1">:{conn.remotePath}</span>}
                                            </span>
                                            <span className="text-xs text-gray-400 truncate">{conn.port} • {conn.privateKeyPath ? 'Key' : 'Password'}</span>
                                        </div>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                removeRecentSSHConnection(conn.host);
                                            }}
                                            className="opacity-0 group-hover:opacity-100 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-all"
                                            title="Remove from history"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className={clsx("p-6 overflow-y-auto flex-1", step === 'connect' && recentSSHConnections.length > 0 ? "w-2/3" : "w-full")}>
                        {step === 'connect' ? (
                            <div className="space-y-4">
                                <div className="grid grid-cols-4 gap-4">
                                    <div className="col-span-3">
                                        <label className="block text-xs font-medium text-gray-500 mb-1">Host</label>
                                        <input
                                            type="text"
                                            value={host}
                                            onChange={e => setHost(e.target.value)}
                                            className="w-full bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                            placeholder="example.com"
                                        />
                                    </div>
                                    <div className="col-span-1">
                                        <label className="block text-xs font-medium text-gray-500 mb-1">Port</label>
                                        <input
                                            type="number"
                                            value={port}
                                            onChange={e => setPort(e.target.value)}
                                            className="w-full bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                            placeholder="22"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Username</label>
                                    <input
                                        type="text"
                                        value={username}
                                        onChange={e => setUsername(e.target.value)}
                                        className="w-full bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                        placeholder="root"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Authentication Method</label>
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="authMethod"
                                                checked={authMethod === 'password'}
                                                onChange={() => setAuthMethod('password')}
                                                className="text-blue-500"
                                            />
                                            <span className="text-sm">Password</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="authMethod"
                                                checked={authMethod === 'privateKey'}
                                                onChange={() => setAuthMethod('privateKey')}
                                                className="text-blue-500"
                                            />
                                            <span className="text-sm">Private Key</span>
                                        </label>
                                    </div>
                                </div>

                                {authMethod === 'password' ? (
                                    <div>
                                        <label className="block text-xs font-medium text-gray-500 mb-1">Password</label>
                                        <input
                                            type="password"
                                            value={password}
                                            onChange={e => setPassword(e.target.value)}
                                            className="w-full bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                            placeholder="••••••••"
                                        />
                                    </div>
                                ) : (
                                    <div>
                                        <label className="block text-xs font-medium text-gray-500 mb-1">Private Key Path</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={privateKeyPath}
                                                onChange={e => setPrivateKeyPath(e.target.value)}
                                                className="flex-1 bg-gray-50 dark:bg-[#1e1e1e] border border-gray-300 dark:border-[#3e3e42] rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                                placeholder="/path/to/id_rsa"
                                            />
                                            <button
                                                onClick={handleSelectKeyFile}
                                                className="px-3 py-2 bg-gray-100 dark:bg-[#333] border border-gray-300 dark:border-[#3e3e42] rounded hover:bg-gray-200 dark:hover:bg-[#454545]"
                                            >
                                                <Key size={16} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col h-[400px]">
                                {/* Path Bar */}
                                <div className="flex items-center gap-2 mb-2 p-1 bg-gray-100 dark:bg-[#1e1e1e] rounded border border-gray-200 dark:border-[#3e3e42]">
                                    <button
                                        onClick={() => handleNavigate('~')}
                                        className="p-1 hover:bg-gray-200 dark:hover:bg-[#333] rounded text-blue-500"
                                        title="Home"
                                    >
                                        <Home size={16} />
                                    </button>
                                    <div className="h-4 w-px bg-gray-300 dark:bg-[#454545]"></div>
                                    <input
                                        type="text"
                                        value={currentPath}
                                        onChange={(e) => setCurrentPath(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleNavigate(currentPath);
                                        }}
                                        className="flex-1 bg-transparent border-none outline-none text-sm font-mono"
                                    />
                                    <button
                                        onClick={() => handleNavigate(currentPath)}
                                        className="p-1 hover:bg-gray-200 dark:hover:bg-[#333] rounded"
                                        title="Go"
                                    >
                                        <ArrowRight size={16} />
                                    </button>
                                </div>

                                {/* File List */}
                                <div className="flex-1 border border-gray-200 dark:border-[#3e3e42] rounded bg-gray-50 dark:bg-[#1e1e1e] overflow-y-auto font-mono text-sm">
                                    {isLoading ? (
                                        <div className="h-full flex flex-col items-center justify-center text-gray-500">
                                            <Loader2 size={32} className="animate-spin mb-2" />
                                            <p>Listing directory...</p>
                                        </div>
                                    ) : (
                                        <div>
                                            {/* Parent Directory Link */}
                                            <div
                                                className="flex items-center gap-2 px-3 py-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer select-none border-b border-gray-100 dark:border-[#2d2d2d]"
                                                onDoubleClick={() => {
                                                    // Simple parent navigation logic
                                                    // If path ends with /, string it. Then find last /.
                                                    let p = currentPath.replace(/\/$/, '');
                                                    const lastSlash = p.lastIndexOf('/');
                                                    if (lastSlash > 0) {
                                                        handleNavigate(p.substring(0, lastSlash));
                                                    } else {
                                                        handleNavigate('/');
                                                    }
                                                }}
                                            >
                                                <ArrowUp size={16} className="text-gray-400" />
                                                <span>..</span>
                                            </div>

                                            {fileList.map((file, i) => (
                                                <div
                                                    key={i}
                                                    className={clsx(
                                                        "flex items-center gap-2 px-3 py-2 cursor-pointer select-none border-b border-gray-100 dark:border-[#2d2d2d] transition-colors",
                                                        selectedFile === file.path && !file.is_dir ? "bg-blue-100 dark:bg-blue-900/40" : "hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                    )}
                                                    onClick={() => {
                                                        if (!file.is_dir) setSelectedFile(file.path);
                                                    }}
                                                    onDoubleClick={() => {
                                                        if (file.is_dir) {
                                                            if (file.path.startsWith('./')) {
                                                                const newPath = currentPath === '~' || currentPath === '.'
                                                                    ? file.name
                                                                    : `${currentPath.replace(/\/$/, '')}/${file.name}`;
                                                                handleNavigate(newPath);
                                                            } else {
                                                                handleNavigate(file.path);
                                                            }
                                                        }
                                                    }}
                                                >
                                                    {file.is_dir ? (
                                                        <Folder size={16} className="text-yellow-500 fill-yellow-500/20" />
                                                    ) : (
                                                        <FileIcon size={16} className="text-gray-400" />
                                                    )}
                                                    <span className={file.is_dir ? "font-bold text-blue-600 dark:text-blue-400" : ""}>{file.name}</span>
                                                </div>
                                            ))}
                                            {fileList.length === 0 && (
                                                <div className="p-4 text-center text-gray-400 italic">Empty directory</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm rounded border border-red-200 dark:border-red-900">
                                Error: {error}
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-200 dark:border-[#3e3e42] bg-gray-50/50 dark:bg-[#1e1e1e] rounded-b-xl flex justify-between items-center">
                    {step === 'browse' ? (
                        <div className="text-xs text-gray-500 truncate max-w-[300px]">
                            {selectedFile ? `Selected: ${selectedFile}` : "Double-click folder to navigate"}
                        </div>
                    ) : (
                        <div className="text-xs text-gray-400">
                            {recentSSHConnections.length > 0 && "Select a recent connection or enter new details"}
                        </div>
                    )}

                    <div className="flex gap-2">
                        <button
                            onClick={onClose}
                            className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] rounded transition-colors"
                        >
                            Cancel
                        </button>
                        {step === 'connect' ? (
                            <button
                                onClick={() => handleConnectAndList('.')}
                                disabled={isLoading}
                                className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Server size={16} />}
                                Connect
                            </button>
                        ) : (
                            <button
                                onClick={handleOpenSelected}
                                disabled={!selectedFile || isLoading}
                                className="px-4 py-2 text-sm bg-green-600 hover:bg-green-500 text-white rounded font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                Open File
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
