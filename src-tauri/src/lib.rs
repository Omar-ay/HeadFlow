use std::fs;
use std::path::PathBuf;

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_text_file_atomic(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }

    let tmp_path = PathBuf::from(format!("{}.tmp", path));
    if let Err(e) = fs::write(&tmp_path, contents.as_bytes()) {
        let _ = fs::remove_file(&tmp_path);
        return Err(e.to_string());
    }

    if fs::rename(&tmp_path, &target).is_err() {
        let write_res = fs::write(&target, contents.as_bytes());
        let _ = fs::remove_file(&tmp_path);
        write_res.map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
fn write_binary_file(path: String, bytes: Vec<u8>) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    fs::write(&target, &bytes).map_err(|e| e.to_string())
}

fn purge_legacy_webview_service_worker() {
    #[cfg(target_os = "windows")]
    {
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
            let sw_dir = PathBuf::from(local_app_data)
                .join("com.omarayyash.headflow")
                .join("EBWebView")
                .join("Default")
                .join("Service Worker");
            if sw_dir.exists() {
                let _ = fs::remove_dir_all(&sw_dir);
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    purge_legacy_webview_service_worker();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_text_file,
            write_text_file_atomic,
            write_binary_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running HeadFlow");
}
