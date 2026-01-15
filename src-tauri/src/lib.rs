use std::fs::File;
use std::io::{BufRead, BufReader, Seek, SeekFrom};
use std::path::PathBuf;
use tauri::{Emitter, Runtime};
use rev_lines::RevLines;
use serde::Serialize; // 직렬화를 위해 필요

#[derive(Serialize, Clone)]
struct LogUpdate {
    path: String,
    lines: Vec<String>,
}

#[derive(Serialize, Clone)]
struct LogTruncated {
    path: String,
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_logs, start_tail])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
