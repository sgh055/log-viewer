use std::fs::File;
use std::io::{BufRead, BufReader, Seek, SeekFrom};
use std::path::PathBuf;
use std::net::TcpStream;
use tauri::{Emitter, Runtime};
use rev_lines::RevLines;
use serde::{Serialize, Deserialize};
use ssh2::Session;

#[derive(Serialize, Clone)]
struct LogUpdate {
    path: String,
    lines: Vec<String>,
}

#[derive(Serialize, Clone)]
struct LogTruncated {
    path: String,
}

#[derive(Deserialize)]
struct SSHConfig {
    host: String,
    port: u16,
    username: String,
    password: Option<String>,
    private_key_path: Option<String>,
}

// 파일의 마지막 N줄을 읽는 함수 (초기 로딩용)
#[tauri::command]
async fn read_logs(path: String, count: usize) -> Result<Vec<String>, String> {
    let file = File::open(&path).map_err(|e| e.to_string())?;
    let rev_lines = RevLines::new(file);
    
    // 뒤에서부터 count만큼 읽기 (메모리 효율성)
    let mut lines: Vec<String> = rev_lines
        .take(count)
        .map(|l| l.unwrap_or_default())
        .collect();
        
    lines.reverse();
    Ok(lines)
}

// 실시간 파일 감시 함수
#[tauri::command]
async fn start_tail<R: Runtime>(
    window: tauri::Window<R>,
    path: String,
) -> Result<(), String> {
    let path_buf = PathBuf::from(&path);
    if !path_buf.exists() {
        return Err("File not found".into());
    }
    
    let path_clone = path.clone();

    // 별도 스레드에서 감시 시작
    tokio::spawn(async move {
        let mut file = match File::open(&path_buf) {
            Ok(f) => f,
            Err(_) => return,
        };
        
        let mut pos = match file.metadata() {
            Ok(m) => m.len(),
            Err(_) => return,
        };

        loop {
            tokio::time::sleep(tokio::time::Duration::from_millis(200)).await;
            
            let metadata = match file.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };

            let new_len = metadata.len();
            if new_len > pos {
                // 추가된 부분만 읽기
                if file.seek(SeekFrom::Start(pos)).is_err() { continue; }
                
                let reader = BufReader::new(&file);
                let new_lines: Vec<String> = reader.lines().map(|l| l.unwrap_or_default()).collect();
                
                if !new_lines.is_empty() {
                    let payload = LogUpdate {
                        path: path_clone.clone(),
                        lines: new_lines,
                    };
                    // 전역 이벤트로 발송하되, 페이로드에 path를 포함하여 프론트엔드가 구분하도록 함
                    let _ = window.emit("log-update", payload);
                }
                pos = new_len;
            } else if new_len < pos {
                // 파일이 줄어듬 (Truncated)
                pos = new_len;
                let payload = LogTruncated { path: path_clone.clone() };
                let _ = window.emit("log-truncated", payload);
            }
        }
    });

    Ok(())
}

#[tauri::command]
async fn start_ssh_tail<R: Runtime>(
    window: tauri::Window<R>,
    frontend_path: String, // This is the ID used in frontend (e.g. ssh://host/path)
    config: SSHConfig,
    remote_path: String,
) -> Result<(), String> {
    
    // Spawn a blocking thread because ssh2 is blocking
    std::thread::spawn(move || {
        let tcp = match TcpStream::connect(format!("{}:{}", config.host, config.port)) {
            Ok(t) => t,
            Err(e) => {
                let _ = window.emit("log-update", LogUpdate {
                    path: frontend_path.clone(),
                    lines: vec![format!("Connection failed: {}", e)],
                });
                return;
            }
        };

        let mut sess = match Session::new() {
            Ok(s) => s,
            Err(e) => {
                let _ = window.emit("log-update", LogUpdate {
                    path: frontend_path.clone(),
                    lines: vec![format!("Session creation failed: {}", e)],
                });
                return;
            }
        };

        sess.set_tcp_stream(tcp);
        if let Err(e) = sess.handshake() {
            let _ = window.emit("log-update", LogUpdate {
                path: frontend_path.clone(),
                lines: vec![format!("Handshake failed: {}", e)],
            });
            return;
        }

        let auth_res = if let Some(key_path) = config.private_key_path {
             sess.userauth_pubkey_file(&config.username, None, std::path::Path::new(&key_path), None)
        } else if let Some(password) = config.password {
             sess.userauth_password(&config.username, &password)
        } else {
             Err(ssh2::Error::from_errno(ssh2::ErrorCode::Session(-1))) // No auth method provided
        };

        if let Err(e) = auth_res {
             let _ = window.emit("log-update", LogUpdate {
                path: frontend_path.clone(),
                lines: vec![format!("Authentication failed: {}", e)],
            });
            return;
        }

        let mut channel = match sess.channel_session() {
            Ok(c) => c,
            Err(e) => {
                 let _ = window.emit("log-update", LogUpdate {
                    path: frontend_path.clone(),
                    lines: vec![format!("Channel creation failed: {}", e)],
                });
                return;
            }
        };

        // Execute tail -f
        let cmd = format!("tail -f \"{}\"", remote_path);
        if let Err(e) = channel.exec(&cmd) {
             let _ = window.emit("log-update", LogUpdate {
                path: frontend_path.clone(),
                lines: vec![format!("Command execution failed: {}", e)],
            });
            return;
        }

        let mut reader = BufReader::new(channel);
        let mut buffer = String::new();

        loop {
            // Blocking read line
            match reader.read_line(&mut buffer) {
                Ok(0) => break, // EOF
                Ok(_) => {
                    let lines: Vec<String> = buffer.lines().map(|s| s.to_string()).collect();
                    if !lines.is_empty() {
                         let _ = window.emit("log-update", LogUpdate {
                            path: frontend_path.clone(),
                            lines: lines,
                        });
                    }
                    buffer.clear();
                }
                Err(e) => {
                     let _ = window.emit("log-update", LogUpdate {
                        path: frontend_path.clone(),
                        lines: vec![format!("Read error: {}", e)],
                    });
                    break;
                }
            }
        }
    });

    Ok(())
}

#[derive(Serialize)]
struct SSHFileEntry {
    name: String,
    is_dir: bool,
    path: String,
}

#[tauri::command]
async fn list_ssh_directory(
    config: SSHConfig,
    path: String,
) -> Result<Vec<SSHFileEntry>, String> {
    
    // Connect to SSH Server (reusing logic, could be refactored into helper but keeping simple for now)
    let tcp = TcpStream::connect(format!("{}:{}", config.host, config.port))
        .map_err(|e| format!("Connection failed: {}", e))?;

    let mut sess = Session::new().map_err(|e| format!("Session creation failed: {}", e))?;
    sess.set_tcp_stream(tcp);
    sess.handshake().map_err(|e| format!("Handshake failed: {}", e))?;

    if let Some(key_path) = config.private_key_path {
        sess.userauth_pubkey_file(&config.username, None, std::path::Path::new(&key_path), None)
            .map_err(|e| format!("Auth failed: {}", e))?;
    } else if let Some(password) = config.password {
        sess.userauth_password(&config.username, &password)
            .map_err(|e| format!("Auth failed: {}", e))?;
    } else {
        return Err("No auth method provided".into());
    }
    
    // SFTP Session
    let sftp = sess.sftp().map_err(|e| format!("SFTP init failed: {}", e))?;
    let path_path = std::path::Path::new(&path);
    let entries = sftp.readdir(path_path).map_err(|e| format!("Read dir failed: {}", e))?;
    
    let mut file_list = Vec::new();
    for (path_buf, stat) in entries {
        let name = path_buf.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
            
        // Filter out . and ..
        if name == "." || name == ".." {
            continue;
        }

        let is_dir = stat.is_dir();
        // Convert PathBuf to String safely
        let full_path = path_buf.to_string_lossy().to_string();
        
        file_list.push(SSHFileEntry {
            name,
            is_dir,
            path: full_path,
        });
    }
    
    // Sort directories first, then files
    file_list.sort_by(|a, b| {
        if a.is_dir == b.is_dir {
            a.name.cmp(&b.name)
        } else {
            b.is_dir.cmp(&a.is_dir)
        }
    });

    Ok(file_list)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_logs, start_tail, start_ssh_tail, list_ssh_directory])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
