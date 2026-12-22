// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Updates from the app (js/updater.js, docs/ANALISI_AGGIORNAMENTI.md). tauri-plugin-updater reads the
// endpoint and the public key from tauri.conf.json, downloads the package for this platform, checks its
// signature and puts it in place of the app. The download runs as a task that reports to the window with
// events (update:progress, update:done, update:failed) and that update_cancel stops.
use std::sync::Mutex;

use serde::Serialize;
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_updater::UpdaterExt;

#[derive(Default)]
pub struct UpdateState {
  task: Mutex<Option<JoinHandle<()>>>,
  // Windows: the installer ends the app at once, so it starts only after the questions on unsaved documents
  #[cfg(target_os = "windows")]
  downloaded: Mutex<Option<(tauri_plugin_updater::Update, Vec<u8>)>>,
  pub relaunch: Mutex<bool>, // the app restarts once its windows have closed (update_restart in main.rs)
}

#[derive(Clone, Serialize)]
struct Progress {
  done: u64,
  total: Option<u64>,
  phase: &'static str,
}

// The target as latest.json names it: darwin-aarch64, darwin-x86_64, windows-x86_64, linux-x86_64.
#[tauri::command]
pub fn update_target() -> String {
  let os = match std::env::consts::OS {
    "macos" => "darwin",
    o => o,
  };
  // latest.json's linux-x86_64 is the AppImage; a package of the system (.deb) is only told of the new version
  let system = matches!(tauri::utils::platform::bundle_type(), Some(tauri::utils::config::BundleType::Deb | tauri::utils::config::BundleType::Rpm));
  format!("{os}-{}{}", std::env::consts::ARCH, if system { "-package" } else { "" })
}

#[tauri::command]
pub fn update_install(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
  let state = app.state::<UpdateState>();
  let mut task = state.task.lock().unwrap();
  if task.as_ref().is_some_and(|t| !t.inner().is_finished()) {
    return Err("an update is already downloading".into());
  }
  let label = window.label().to_string();
  let app2 = app.clone();
  *task = Some(tauri::async_runtime::spawn(async move {
    let emit = |event: &str, payload: Progress| {
      let _ = app2.emit_to(label.as_str(), event, payload);
    };
    let result: Result<(), String> = async {
      let update = app2.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?.ok_or("no update for this platform")?;
      let mut done: u64 = 0;
      let bytes = update
        .download(
          |chunk, total| {
            done += chunk as u64;
            emit("update:progress", Progress { done, total, phase: "download" });
          },
          || {},
        )
        .await
        .map_err(|e| e.to_string())?;
      emit("update:progress", Progress { done: bytes.len() as u64, total: Some(bytes.len() as u64), phase: "install" });
      #[cfg(target_os = "windows")]
      {
        *app2.state::<UpdateState>().downloaded.lock().unwrap() = Some((update, bytes));
        Ok(())
      }
      #[cfg(not(target_os = "windows"))]
      update.install(bytes).map_err(|e| e.to_string())
    }
    .await;
    match result {
      Ok(()) => {
        let _ = app2.emit_to(label.as_str(), "update:done", ());
      }
      Err(e) => {
        let _ = app2.emit_to(label.as_str(), "update:failed", e);
      }
    }
  }));
  Ok(())
}

#[cfg(target_os = "windows")]
pub fn install_downloaded(app: &AppHandle) {
  let ready = app.state::<UpdateState>().downloaded.lock().unwrap().take();
  if let Some((update, bytes)) = ready {
    if let Err(e) = update.install(bytes) {
      eprintln!("update: {e}");
    }
  }
}

#[tauri::command]
pub fn update_cancel(app: AppHandle, window: WebviewWindow) {
  if let Some(t) = app.state::<UpdateState>().task.lock().unwrap().take() {
    if !t.inner().is_finished() {
      t.abort();
      let _ = app.emit_to(window.label(), "update:failed", "cancelled");
    }
  }
}

// Opens a page of the project in the browser: only https addresses (the release page, the web edition).
#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
  if !url.starts_with("https://") || url.chars().any(|c| c.is_whitespace() || c == '"' || c == '\'') {
    return Err("refused address".into());
  }
  #[cfg(target_os = "macos")]
  let r = std::process::Command::new("open").arg(&url).spawn();
  #[cfg(target_os = "windows")]
  let r = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn(); // no shell: an & in the address stays text
  #[cfg(all(unix, not(target_os = "macos")))]
  let r = std::process::Command::new("xdg-open").arg(&url).spawn();
  r.map(|_| ()).map_err(|e| e.to_string())
}
