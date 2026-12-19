#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod voxel_core;

use serde::Serialize;
use voxel_core::{ShapeGenParams, VoxShapeInput};

#[derive(Serialize)]
struct RuntimeInfo {
    engine: &'static str,
    threads: usize,
    platform: &'static str,
}

#[derive(Serialize)]
struct SaveFileResult {
    saved: bool,
    path: Option<String>,
}

#[tauri::command]
fn rust_get_runtime_info() -> RuntimeInfo {
    RuntimeInfo {
        engine: "rust-native",
        threads: rayon::current_num_threads(),
        platform: std::env::consts::OS,
    }
}

#[tauri::command]
async fn rust_generate_shape(params: ShapeGenParams) -> Result<tauri::ipc::Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        voxel_core::generate_shape_packed(&params)
    })
    .await
    .map_err(|e| format!("Shape generation worker error: {}", e))?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
async fn rust_save_binary_file(
    default_name: String,
    filter_name: String,
    extensions: Vec<String>,
    data_base64: String,
) -> Result<SaveFileResult, String> {
    let bytes = voxel_core::decode_base64(&data_base64)?;
    tauri::async_runtime::spawn_blocking(move || {
        let ext_refs: Vec<&str> = extensions.iter().map(|s| s.as_str()).collect();
        let mut dialog = rfd::FileDialog::new().set_file_name(&default_name);
        if !ext_refs.is_empty() {
            dialog = dialog.add_filter(&filter_name, &ext_refs);
        }
        match dialog.save_file() {
            Some(path) => {
                std::fs::write(&path, &bytes)
                    .map_err(|e| format!("Failed to write file to disk: {}", e))?;
                Ok(SaveFileResult {
                    saved: true,
                    path: Some(path.to_string_lossy().into_owned()),
                })
            }
            None => Ok(SaveFileResult {
                saved: false,
                path: None,
            }),
        }
    })
    .await
    .map_err(|e| format!("Save dialog worker error: {}", e))?
}

#[tauri::command]
async fn rust_export_separate_vox_zip_to_disk(
    default_name: String,
    shapes: Vec<VoxShapeInput>,
) -> Result<SaveFileResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let zip_bytes = voxel_core::export_separate_vox_zip_parallel(&shapes);
        let dialog = rfd::FileDialog::new()
            .set_file_name(&default_name)
            .add_filter("ZIP Archive", &["zip"]);
        match dialog.save_file() {
            Some(path) => {
                std::fs::write(&path, &zip_bytes)
                    .map_err(|e| format!("Failed to write ZIP archive: {}", e))?;
                Ok(SaveFileResult {
                    saved: true,
                    path: Some(path.to_string_lossy().into_owned()),
                })
            }
            None => Ok(SaveFileResult {
                saved: false,
                path: None,
            }),
        }
    })
    .await
    .map_err(|e| format!("ZIP export worker error: {}", e))?
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            rust_get_runtime_info,
            rust_generate_shape,
            rust_save_binary_file,
            rust_export_separate_vox_zip_to_disk
        ])
        .run(tauri::generate_context!())
        .expect("error while running voxlshape");
}
