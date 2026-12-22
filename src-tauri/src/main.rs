/*
Copyright (C) 2026 Luca Sabatucci
SPDX-License-Identifier: GPL-3.0-or-later

This file is part of Segmento.
Segmento is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.
*/

// Segmento — Tauri shell: editor windows with real document tabs, native menus and file dialogs.
// The page (index.html + js/) is the same one that runs in a browser; js/native-tauri.js
// gives it a `window.native` bridge that calls the commands below.
// without this Windows opens a console window next to the app
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use serde_json::Value;
use tauri::ipc::{InvokeBody, Request};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
#[cfg(target_os = "macos")]
use tauri::LogicalPosition;
use tauri::{AppHandle, Emitter, Manager, RunEvent, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind, MessageDialogResult};

mod update;
#[cfg(target_os = "windows")]
use update::install_downloaded;
use update::{open_external, update_cancel, update_install, update_target, UpdateState};
mod style_page;
use style_page::fetch_style_page;

// documents are saved as .oc; .ogclone (the first name of the format) still opens
const DOC_EXTS: &[&str] = &["oc", "ogclone", "graffle"];
const MAX_RECENT: usize = 10;
// Only the Mac has a native menu bar. On Windows and Linux the commands and their shortcuts are in the page, as on the web.
const MENU_BAR: bool = cfg!(target_os = "macos");

#[derive(Default)]
struct WinInfo {
  ready: bool,
  edited: bool,
  pristine: bool,
  force_close: bool,
  title: String,
  pending_open: Option<PathBuf>,
  menu: Option<Value>,
  text_focus: bool,
}

#[derive(Default)]
struct AppState {
  wins: Mutex<HashMap<String, WinInfo>>,
  counter: Mutex<u32>,
  quitting: Mutex<bool>,
  last_export_dir: Mutex<Option<PathBuf>>,
  export_dir: Mutex<Option<PathBuf>>, // folder chosen for the multi-file export in progress
  recent: Mutex<Vec<PathBuf>>,
  strings: Mutex<HashMap<String, String>>, // the page's native.* texts in the chosen language (set_strings)
}

// A text of the native menus and dialogs in the page's language; English until the page sends its table.
fn tx(app: &AppHandle, key: &str, en: &str) -> String {
  app.state::<AppState>().strings.lock().unwrap().get(key).cloned().unwrap_or_else(|| en.to_string())
}

// An .oc file is a ZIP archive: its bytes travel to the page in base64.
#[derive(Serialize, Clone)]
struct OpenPayload {
  path: String,
  data: String,
}

fn base64(b: &[u8]) -> String {
  const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let mut out = String::with_capacity((b.len() + 2) / 3 * 4);
  for c in b.chunks(3) {
    let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
    out.push(T[(n >> 18) as usize & 63] as char);
    out.push(T[(n >> 12) as usize & 63] as char);
    out.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
    out.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
  }
  out
}

fn test_mode() -> bool {
  std::env::var("SEGMENTO_TEST").map(|v| v == "1").unwrap_or(false)
}

/* ---------------- windows ---------------- */

#[cfg(target_os = "macos")]
fn set_dock_icon(app: &AppHandle) {
  use objc2::{AnyThread, MainThreadMarker};
  use objc2_app_kit::{NSApplication, NSImage};
  use objc2_foundation::NSData;
  let _ = app.run_on_main_thread(move || {
    let mtm = MainThreadMarker::new().expect("AppKit main thread");
    let bytes: &[u8] = include_bytes!("../icons/icon.png"); // the same in light and dark mode
    if let Some(image) = NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(bytes)) {
      // AppKit runs on the main thread and retains the application icon.
      unsafe { NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&image)) };
    }
  });
}

fn create_window(app: &AppHandle, open: Option<PathBuf>) -> tauri::Result<WebviewWindow> {
  let state = app.state::<AppState>();
  let label = {
    let mut c = state.counter.lock().unwrap();
    *c += 1;
    format!("doc{}", *c)
  };
  state.wins.lock().unwrap().insert(label.clone(), WinInfo { pristine: open.is_none(), pending_open: open, title: "Untitled".into(), ..Default::default() });

  // cascade new windows a little, like document windows on macOS
  let mut pos: (f64, f64) = (60.0, 40.0);
  if let Some(last) = app.webview_windows().values().filter(|w| w.label() != label).last() {
    if let (Ok(p), Ok(scale)) = (last.outer_position(), last.scale_factor()) {
      let lp = p.to_logical::<f64>(scale);
      pos = (lp.x + 24.0, lp.y + 24.0);
    }
  }
  // never larger than the screen (a 1366×768 laptop), nor cascaded out of it
  let mut size: (f64, f64) = (1440.0, 900.0);
  if let Ok(Some(mon)) = app.primary_monitor() {
    let (scale, area) = (mon.scale_factor(), mon.work_area());
    let (free, origin) = (area.size.to_logical::<f64>(scale), area.position.to_logical::<f64>(scale));
    let title_bar = if MENU_BAR { 0.0 } else { 40.0 }; // the size is the page's: elsewhere the system adds its title bar
    size = (size.0.min(free.width - 16.0).max(820.0), size.1.min(free.height - title_bar).max(520.0));
    let on_primary = pos.0 >= origin.x && pos.0 < origin.x + free.width;
    if on_primary && (pos.0 + size.0 > origin.x + free.width || pos.1 + size.1 + title_bar > origin.y + free.height) {
      pos = (origin.x + ((free.width - size.0) / 2.0).clamp(0.0, 60.0), origin.y);
    }
  }
  let mut b = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
    .title("Untitled")
    .inner_size(size.0, size.1)
    .min_inner_size(820.0, 520.0)
    .position(pos.0, pos.1)
    .visible(false)
    .disable_drag_drop_handler();
  #[cfg(target_os = "macos")]
  {
    b = b.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true).traffic_light_position(LogicalPosition::new(16.0, 20.0));
  }
  if test_mode() {
    b = b.initialization_script("window.__SEGMENTO_TEST__ = true;");
  }
  let win = b.build()?;
  #[cfg(target_os = "macos")]
  set_dock_icon(app);
  // show the window even if the page never reports ready
  if !test_mode() {
    let w = win.clone();
    std::thread::spawn(move || {
      std::thread::sleep(std::time::Duration::from_secs(3));
      let _ = w.show();
    });
  }
  Ok(win)
}

// An .graffle package (a folder: data.plist, imageN.*, QuickLook/…) → a stored ZIP of its files,
// the shape the frontend reads.
fn crc32(data: &[u8]) -> u32 {
  let mut c: u32 = 0xffff_ffff;
  for &b in data {
    c ^= b as u32;
    for _ in 0..8 { c = if c & 1 != 0 { 0xedb8_8320 ^ (c >> 1) } else { c >> 1 }; }
  }
  !c
}
fn zip_folder(dir: &Path) -> std::io::Result<Vec<u8>> {
  let mut names: Vec<PathBuf> = std::fs::read_dir(dir)?.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.is_file()).collect();
  names.sort();
  let (mut out, mut central, mut count) = (Vec::new(), Vec::new(), 0u16);
  for p in names {
    let data = std::fs::read(&p)?;
    let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let (crc, len, off) = (crc32(&data), data.len() as u32, out.len() as u32);
    let mut head = vec![];
    head.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
    head.extend_from_slice(&[20, 0, 0, 0x08, 0, 0, 0, 0, 0x21, 0]);
    head.extend_from_slice(&crc.to_le_bytes()); head.extend_from_slice(&len.to_le_bytes()); head.extend_from_slice(&len.to_le_bytes());
    head.extend_from_slice(&(name.len() as u16).to_le_bytes()); head.extend_from_slice(&[0, 0]);
    out.extend_from_slice(&head); out.extend_from_slice(name.as_bytes()); out.extend_from_slice(&data);
    central.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
    central.extend_from_slice(&[20, 0]); central.extend_from_slice(&head[4..30]);
    central.extend_from_slice(&[0; 10]); central.extend_from_slice(&off.to_le_bytes());
    central.extend_from_slice(name.as_bytes());
    count += 1;
  }
  let (cd_off, cd_len) = (out.len() as u32, central.len() as u32);
  out.extend_from_slice(&central);
  out.extend_from_slice(&0x0605_4b50u32.to_le_bytes()); out.extend_from_slice(&[0, 0, 0, 0]);
  out.extend_from_slice(&count.to_le_bytes()); out.extend_from_slice(&count.to_le_bytes());
  out.extend_from_slice(&cd_len.to_le_bytes()); out.extend_from_slice(&cd_off.to_le_bytes()); out.extend_from_slice(&[0, 0]);
  Ok(out)
}

fn read_doc(app: &AppHandle, path: &Path) -> Option<OpenPayload> {
  match if path.is_dir() { zip_folder(path) } else { std::fs::read(path) } {
    Ok(bytes) => {
      add_recent(app, path);
      Some(OpenPayload { path: path.to_string_lossy().into_owned(), data: base64(&bytes) })
    }
    Err(err) => {
      let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
      app.dialog().message(err.to_string()).title(tx(app, "native.openFailed", "The document “{name}” could not be opened.").replace("{name}", &name)).kind(MessageDialogKind::Warning).show(|_| {});
      None
    }
  }
}

// Open into the focused editor: the frontend owns real document tabs.
fn open_path(app: &AppHandle, path: PathBuf) {
  let state = app.state::<AppState>();
  let target = {
    let mut wins = state.wins.lock().unwrap();
    let focused = app.webview_windows().values().find(|w| w.is_focused().unwrap_or(false)).map(|w| w.label().to_string());
    let chosen = focused.filter(|label| wins.contains_key(label)).or_else(|| wins.keys().next().cloned());
    let found = chosen.and_then(|label| wins.get_mut(&label).map(|w| (label,w)));
    match found {
      Some((_, info)) if !info.ready => {
        info.pending_open = Some(path.clone());
        info.pristine = false;
        return;
      }
      Some((label, info)) => {
        info.pristine = false;
        Some(label)
      }
      None => None,
    }
  };
  match target {
    Some(label) => {
      if let Some(payload) = read_doc(app, &path) {
        let _ = app.emit_to(label.as_str(), "doc:open", payload);
      }
      if let Some(w) = app.get_webview_window(&label) {
        let _ = w.show();
        let _ = w.set_focus();
      }
    }
    None => {
      let _ = create_window(app, Some(path));
    }
  }
}

#[cfg(target_os = "macos")]
fn set_ns_window_state(win: &WebviewWindow, edited: bool, path: String) {
  let w = win.clone();
  let _ = win.run_on_main_thread(move || {
    if let Ok(ns) = w.ns_window() {
      let ns = ns as *mut objc2::runtime::AnyObject;
      let s = objc2_foundation::NSString::from_str(&path);
      unsafe {
        let _: () = objc2::msg_send![&*ns, setDocumentEdited: edited];
        let _: () = objc2::msg_send![&*ns, setRepresentedFilename: &*s];
      }
    }
  });
}

/* ---------------- close & quit ---------------- */

fn on_close_requested(win: &tauri::Window, api: &tauri::CloseRequestApi) {
  let app = win.app_handle().clone();
  let label = win.label().to_string();
  let state = app.state::<AppState>();
  let title = {
    let wins = state.wins.lock().unwrap();
    match wins.get(&label) {
      Some(i) if i.edited && !i.force_close => i.title.clone(),
      _ => return,
    }
  };
  api.prevent_close();
  let Some(ww) = app.get_webview_window(&label) else { return };
  let app2 = app.clone();
  let (save, dont) = (tx(&app, "native.save", "Save"), tx(&app, "native.dontSave", "Don’t Save"));
  let (save2, dont2) = (save.clone(), dont.clone());
  app
    .dialog()
    .message(tx(&app, "native.closeMessage", "Your changes will be lost if you don’t save them."))
    .title(tx(&app, "native.closeTitle", "Do you want to save the changes made to the document “{title}”?").replace("{title}", &title))
    .kind(MessageDialogKind::Warning)
    .buttons(MessageDialogButtons::YesNoCancelCustom(save, dont, tx(&app, "native.cancel", "Cancel")))
    .parent(&ww)
    .show_with_result(move |r| {
      let choice = match r {
        MessageDialogResult::Yes => "save",
        MessageDialogResult::No => "discard",
        MessageDialogResult::Custom(s) if s == save2 => "save",
        MessageDialogResult::Custom(s) if s == dont2 => "discard",
        _ => "cancel",
      };
      match choice {
        "save" => {
          let _ = app2.emit_to(label.as_str(), "doc:save-before-close", ());
        }
        "discard" => force_close(&app2, &label),
        _ => {
          *app2.state::<AppState>().quitting.lock().unwrap() = false;
          *app2.state::<UpdateState>().relaunch.lock().unwrap() = false; // the update starts next time
        }
      }
    });
}

fn force_close(app: &AppHandle, label: &str) {
  if let Some(i) = app.state::<AppState>().wins.lock().unwrap().get_mut(label) {
    i.force_close = true;
  }
  if let Some(w) = app.get_webview_window(label) {
    let _ = w.close();
  }
}

fn quit(app: &AppHandle) {
  let windows: Vec<_> = app.webview_windows().into_values().collect();
  if windows.is_empty() {
    exit_or_restart(app);
    return;
  }
  *app.state::<AppState>().quitting.lock().unwrap() = true;
  for w in windows {
    let _ = w.close();
  }
}

// The last window has closed while quitting: after an installed update the app starts again.
fn exit_or_restart(app: &AppHandle) {
  #[cfg(target_os = "windows")]
  if *app.state::<UpdateState>().relaunch.lock().unwrap() {
    install_downloaded(app); // starts the installer, which ends this process and opens the new version
  }
  if *app.state::<UpdateState>().relaunch.lock().unwrap() {
    app.restart();
  }
  app.exit(0);
}

// After an update: close every window through the usual save questions, then start again.
#[tauri::command]
fn update_restart(app: AppHandle) {
  *app.state::<UpdateState>().relaunch.lock().unwrap() = true;
  quit(&app);
}

/* ---------------- recent documents ---------------- */

fn recent_file(app: &AppHandle) -> Option<PathBuf> {
  app.path().app_config_dir().ok().map(|d| d.join("recent.json"))
}
fn load_recent(app: &AppHandle) {
  let list: Vec<PathBuf> = recent_file(app).and_then(|f| std::fs::read_to_string(f).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
  *app.state::<AppState>().recent.lock().unwrap() = list;
}
fn save_recent(app: &AppHandle) {
  let list = app.state::<AppState>().recent.lock().unwrap().clone();
  if let Some(f) = recent_file(app) {
    if let Some(d) = f.parent() {
      let _ = std::fs::create_dir_all(d);
    }
    let _ = std::fs::write(f, serde_json::to_string(&list).unwrap_or_default());
  }
}
fn add_recent(app: &AppHandle, path: &Path) {
  {
    let state = app.state::<AppState>();
    let mut list = state.recent.lock().unwrap();
    list.retain(|p| p != path);
    list.insert(0, path.to_path_buf());
    list.truncate(MAX_RECENT);
  }
  save_recent(app);
  refresh_menu(app);
}

/* ---------------- menus ---------------- */

type Item = Box<dyn tauri::menu::IsMenuItem<Wry>>;

fn edit_item(app: &AppHandle, edit: &str, label: &str) -> Option<tauri::Result<PredefinedMenuItem<Wry>>> {
  let t = Some(label);
  Some(match edit {
    "undo" => PredefinedMenuItem::undo(app, t),
    "redo" => PredefinedMenuItem::redo(app, t),
    "cut" => PredefinedMenuItem::cut(app, t),
    "copy" => PredefinedMenuItem::copy(app, t),
    "paste" => PredefinedMenuItem::paste(app, t),
    "selectAll" => PredefinedMenuItem::select_all(app, t),
    _ => return None,
  })
}

fn recent_menu(app: &AppHandle, label: &str) -> tauri::Result<Submenu<Wry>> {
  let sub = Submenu::with_id(app, "recent", label, true)?;
  let list = app.state::<AppState>().recent.lock().unwrap().clone();
  for (i, p) in list.iter().enumerate() {
    let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    sub.append(&MenuItem::with_id(app, format!("recent:{i}"), name, true, None::<&str>)?)?;
  }
  if !list.is_empty() {
    sub.append(&PredefinedMenuItem::separator(app)?)?;
  }
  sub.append(&MenuItem::with_id(app, "recent:clear", tx(app, "native.clearMenu", "Clear Menu"), !list.is_empty(), None::<&str>)?)?;
  Ok(sub)
}

// Turn the page's menu template into native items. Ids are "<window label>|<item id>" so the click
// reaches the window that sent the template. While a text field has focus, Edit items become the
// standard responder actions and plain-key shortcuts (⌫, F2…) are left to the field.
fn to_items(app: &AppHandle, win: &str, list: &[Value], text_focus: bool) -> tauri::Result<Vec<Item>> {
  let mut out: Vec<Item> = Vec::new();
  for it in list {
    let s = |k: &str| it.get(k).and_then(Value::as_str);
    if s("type") == Some("separator") {
      out.push(Box::new(PredefinedMenuItem::separator(app)?));
      continue;
    }
    if let Some(h) = s("header") {
      out.push(Box::new(MenuItem::new(app, h, false, None::<&str>)?));
      continue;
    }
    let label = s("label").unwrap_or("");
    if s("role") == Some("recentDocuments") {
      out.push(Box::new(recent_menu(app, label)?));
      continue;
    }
    if let (true, Some(edit)) = (text_focus, s("edit")) {
      if let Some(item) = edit_item(app, edit, label) {
        out.push(Box::new(item?));
        continue;
      }
    }
    let id = format!("{win}|{}", s("id").unwrap_or(""));
    if let Some(sub) = it.get("submenu").and_then(Value::as_array) {
      let menu = Submenu::with_id(app, id, label, true)?;
      for child in to_items(app, win, sub, text_focus)? {
        menu.append(child.as_ref())?;
      }
      out.push(Box::new(menu));
      continue;
    }
    let enabled = it.get("enabled").and_then(Value::as_bool).unwrap_or(true);
    let mut accel = s("accelerator").map(str::to_string);
    if text_focus && accel.as_deref().is_some_and(|a| !a.contains('+')) {
      accel = None;
    }
    let checked = it.get("checked").and_then(Value::as_bool);
    let item: Item = match checked {
      Some(c) => Box::new(CheckMenuItem::with_id(app, &id, label, enabled, c, accel.as_deref()).or_else(|_| CheckMenuItem::with_id(app, &id, label, enabled, c, None::<&str>))?),
      None => Box::new(MenuItem::with_id(app, &id, label, enabled, accel.as_deref()).or_else(|_| MenuItem::with_id(app, &id, label, enabled, None::<&str>))?),
    };
    out.push(item);
  }
  Ok(out)
}

fn submenu_from(app: &AppHandle, label: &str, items: Vec<Item>) -> tauri::Result<Submenu<Wry>> {
  let sub = Submenu::new(app, label, true)?;
  for i in items {
    sub.append(i.as_ref())?;
  }
  Ok(sub)
}

fn app_menu_tail(app: &AppHandle) -> tauri::Result<Vec<Item>> {
  Ok(vec![
    Box::new(PredefinedMenuItem::separator(app)?),
    Box::new(PredefinedMenuItem::services(app, Some(tx(app, "native.services", "Services").as_str()))?),
    Box::new(PredefinedMenuItem::separator(app)?),
    Box::new(PredefinedMenuItem::hide(app, Some(tx(app, "native.hide", "Hide Segmento").as_str()))?),
    Box::new(PredefinedMenuItem::hide_others(app, Some(tx(app, "native.hideOthers", "Hide Others").as_str()))?),
    Box::new(PredefinedMenuItem::show_all(app, Some(tx(app, "native.showAll", "Show All").as_str()))?),
    Box::new(PredefinedMenuItem::separator(app)?),
    Box::new(MenuItem::with_id(app, "app:quit", tx(app, "native.quit", "Quit Segmento"), true, Some("CmdOrCtrl+Q"))?),
  ])
}

fn window_menu(app: &AppHandle) -> tauri::Result<Submenu<Wry>> {
  let sub = Submenu::new(app, tx(app, "native.window", "Window"), true)?;
  sub.append(&PredefinedMenuItem::minimize(app, Some(tx(app, "native.minimize", "Minimize").as_str()))?)?;
  sub.append(&PredefinedMenuItem::maximize(app, Some(tx(app, "native.zoom", "Zoom").as_str()))?)?;
  sub.append(&PredefinedMenuItem::fullscreen(app, Some(tx(app, "native.fullScreen", "Enter Full Screen").as_str()))?)?;
  sub.append(&PredefinedMenuItem::separator(app)?)?;
  sub.append(&PredefinedMenuItem::bring_all_to_front(app, Some(tx(app, "native.bringAllToFront", "Bring All to Front").as_str()))?)?;
  #[cfg(target_os = "macos")]
  sub.set_as_windows_menu_for_nsapp()?;
  Ok(sub)
}

fn build_menu(app: &AppHandle, win: &str, tpl: &Value, text_focus: bool) -> tauri::Result<Menu<Wry>> {
  let menu = Menu::new(app)?;
  for (i, m) in tpl.as_array().map(Vec::as_slice).unwrap_or(&[]).iter().enumerate() {
    let label = m.get("label").and_then(Value::as_str).unwrap_or("");
    let key = m.get("key").and_then(Value::as_str).unwrap_or(label); // the menu's key: its label is in the page's language
    let items = m.get("submenu").and_then(Value::as_array).map(Vec::as_slice).unwrap_or(&[]);
    if i == 0 {
      let mut all = to_items(app, win, items, text_focus)?;
      all.extend(app_menu_tail(app)?);
      menu.append(&submenu_from(app, "Segmento", all)?)?;
    } else if key == "menu.window" || key == "Window" {
      menu.append(&window_menu(app)?)?;
    } else {
      let sub = submenu_from(app, label, to_items(app, win, items, text_focus)?)?;
      #[cfg(target_os = "macos")]
      if key == "menu.help" || key == "Help" {
        sub.set_as_help_menu_for_nsapp()?;
      }
      menu.append(&sub)?;
    }
  }
  Ok(menu)
}

// Shown while no document window is open.
fn fallback_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
  let menu = Menu::new(app)?;
  menu.append(&submenu_from(app, "Segmento", app_menu_tail(app)?.into_iter().skip(1).collect())?)?;
  let file = Submenu::new(app, tx(app, "native.file", "File"), true)?;
  file.append(&MenuItem::with_id(app, "app:new", tx(app, "native.new", "New"), true, Some("CmdOrCtrl+N"))?)?;
  file.append(&MenuItem::with_id(app, "app:open", tx(app, "native.open", "Open…"), true, Some("CmdOrCtrl+O"))?)?;
  file.append(&recent_menu(app, &tx(app, "native.openRecent", "Open Recent"))?)?;
  menu.append(&file)?;
  let edit = Submenu::new(app, tx(app, "native.edit", "Edit"), true)?;
  for (e, en) in [("undo", "Undo"), ("redo", "Redo"), ("cut", "Cut"), ("copy", "Copy"), ("paste", "Paste"), ("selectAll", "Select All")] {
    edit.append(&edit_item(app, e, &tx(app, &format!("native.{e}"), en)).unwrap()?)?;
  }
  menu.append(&edit)?;
  menu.append(&window_menu(app)?)?;
  Ok(menu)
}

fn apply_menu(app: &AppHandle, label: &str) {
  if !MENU_BAR {
    return;
  }
  let (tpl, focus) = {
    let state = app.state::<AppState>();
    let wins = state.wins.lock().unwrap();
    match wins.get(label).and_then(|w| w.menu.clone().map(|m| (m, w.text_focus))) {
      Some(v) => v,
      None => return,
    }
  };
  match build_menu(app, label, &tpl, focus) {
    Ok(menu) => {
      let _ = app.set_menu(menu);
    }
    Err(e) => eprintln!("menu: {e}"),
  }
}

fn focused_label(app: &AppHandle) -> Option<String> {
  app.webview_windows().into_iter().find(|(_, w)| w.is_focused().unwrap_or(false)).map(|(l, _)| l)
}

fn refresh_menu(app: &AppHandle) {
  if !MENU_BAR {
    return;
  }
  match focused_label(app).or_else(|| app.webview_windows().keys().next().cloned()) {
    Some(l) => apply_menu(app, &l),
    None => {
      if let Ok(m) = fallback_menu(app) {
        let _ = app.set_menu(m);
      }
    }
  }
}

fn on_menu_event(app: &AppHandle, id: &str) {
  match id {
    "app:quit" => quit(app),
    "app:new" => {
      if let Some(win) = app.webview_windows().values().find(|w| w.is_focused().unwrap_or(false)).cloned().or_else(|| app.webview_windows().values().next().cloned()) {
        let _ = win.emit("doc:new", ());
      } else { let _ = create_window(app, None); }
    }
    "app:open" => {
      let app = app.clone();
      std::thread::spawn(move || open_dialog_impl(&app, None));
    }
    "recent:clear" => {
      app.state::<AppState>().recent.lock().unwrap().clear();
      save_recent(app);
      refresh_menu(app);
    }
    _ if id.starts_with("recent:") => {
      let p = id[7..].parse::<usize>().ok().and_then(|i| app.state::<AppState>().recent.lock().unwrap().get(i).cloned());
      if let Some(p) = p {
        open_path(app, p);
      }
    }
    _ => {
      if let Some((label, item)) = id.split_once('|') {
        let _ = app.emit_to(label, "menu:action", item);
      }
    }
  }
}

/* ---------------- dialogs & files ---------------- */

fn open_dialog_impl(app: &AppHandle, win: Option<&WebviewWindow>) {
  let mut d = app.dialog().file().set_title(tx(app, "native.openTitle", "Open")).add_filter(tx(app, "native.documents", "Segmento Documents"), DOC_EXTS);
  if let Some(w) = win {
    d = d.set_parent(w);
  }
  let picked = d.blocking_pick_files().unwrap_or_default();
  for f in picked {
    if let Ok(p) = f.into_path() {
      open_path(app, p);
    }
  }
}

fn pct_decode(s: &str) -> String {
  let b = s.as_bytes();
  let mut out = Vec::with_capacity(b.len());
  let mut i = 0;
  while i < b.len() {
    if b[i] == b'%' && i + 2 < b.len() {
      if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
        out.push(v);
        i += 3;
        continue;
      }
    }
    out.push(b[i]);
    i += 1;
  }
  String::from_utf8_lossy(&out).into_owned()
}

fn header(req: &Request<'_>, name: &str) -> String {
  req.headers().get(name).and_then(|v| v.to_str().ok()).map(pct_decode).unwrap_or_default()
}

fn raw_body<'a>(req: &'a Request<'_>) -> Result<&'a [u8], String> {
  match req.body() {
    InvokeBody::Raw(b) => Ok(b),
    _ => Err("expected binary data".into()),
  }
}

// keep exported names to a plain file name inside the chosen folder
fn base_name(name: &str) -> String {
  Path::new(name).file_name().map(|n| n.to_string_lossy().into_owned()).filter(|n| !n.is_empty() && n != "." && n != "..").unwrap_or_else(|| "Untitled".into())
}

#[tauri::command]
async fn open_dialog(app: AppHandle, window: WebviewWindow) {
  open_dialog_impl(&app, Some(&window));
}

#[derive(Serialize)]
struct ImagePayload {
  name: String,
  data: String,
}

#[tauri::command]
async fn pick_image(app: AppHandle, window: WebviewWindow, extensions: Vec<String>) -> Result<Option<ImagePayload>, String> {
  let filter: Vec<&str> = extensions.iter().map(String::as_str)
    .filter(|ext| !ext.is_empty() && ext.bytes().all(|c| c.is_ascii_alphanumeric()))
    .collect();
  if filter.is_empty() { return Ok(None); }
  let picked = app.dialog().file()
    .set_title(tx(&app, "native.chooseImage", "Choose Image"))
    .set_parent(&window)
    .add_filter(tx(&app, "native.images", "Images"), &filter)
    .blocking_pick_file();
  let Some(path) = picked.and_then(|file| file.into_path().ok()) else { return Ok(None) };
  let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
  let data = std::fs::read(path).map_err(|err| err.to_string())?;
  Ok(Some(ImagePayload { name, data: base64(&data) }))
}

// Save as: body = the .oc bytes, headers = suggested name and current path
#[tauri::command]
async fn save_document(app: AppHandle, window: WebviewWindow, request: Request<'_>) -> Result<Option<String>, String> {
  let content = raw_body(&request)?;
  let (suggested_name, current_path) = (header(&request, "x-name"), header(&request, "x-path"));
  let suggested_name = Some(suggested_name).filter(|s| !s.is_empty());
  let current_path = Some(current_path).filter(|s| !s.is_empty());
  let (dir, file) = match current_path.as_deref().map(Path::new) {
    Some(p) => (p.parent().map(Path::to_path_buf), p.file_name().map(|n| n.to_string_lossy().into_owned())),
    None => (app.path().document_dir().ok(), None),
  };
  // a file opened as .ogclone is offered again as .oc
  let file = file.map(|f| match f.strip_suffix(".ogclone") { Some(stem) => format!("{stem}.oc"), None => f });
  let file = file.unwrap_or_else(|| format!("{}.oc", base_name(suggested_name.as_deref().unwrap_or("Untitled"))));
  let mut d = app.dialog().file().set_title(tx(&app, "native.saveTitle", "Save")).set_parent(&window).set_file_name(file).set_can_create_directories(true).add_filter(tx(&app, "native.document", "Segmento Document"), &["oc"]);
  if let Some(dir) = dir {
    d = d.set_directory(dir);
  }
  let Some(path) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
  std::fs::write(&path, content).map_err(|e| e.to_string())?;
  add_recent(&app, &path);
  Ok(Some(path.to_string_lossy().into_owned()))
}

// Save: body = the .oc bytes, header = the file's path
#[tauri::command]
async fn write_document(request: Request<'_>) -> Result<String, String> {
  let file_path = header(&request, "x-path");
  if file_path.is_empty() {
    return Err("no file path".into());
  }
  std::fs::write(&file_path, raw_body(&request)?).map_err(|e| e.to_string())?;
  Ok(file_path)
}

// one exported file: body = bytes, headers = name / filter / extension
#[tauri::command]
async fn export_file(app: AppHandle, window: WebviewWindow, request: Request<'_>) -> Result<Option<String>, String> {
  let data = raw_body(&request)?;
  let (name, filter, ext) = (base_name(&header(&request, "x-name")), header(&request, "x-filter"), header(&request, "x-ext"));
  let state = app.state::<AppState>();
  let dir = state.last_export_dir.lock().unwrap().clone().or_else(|| app.path().desktop_dir().ok());
  let mut d = app.dialog().file().set_title(tx(&app, "native.exportTitle", "Export")).set_parent(&window).set_file_name(&name).set_can_create_directories(true);
  if !ext.is_empty() {
    d = d.add_filter(&filter, &[ext.as_str()]);
  }
  if let Some(dir) = dir {
    d = d.set_directory(dir);
  }
  let Some(path) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
  std::fs::write(&path, data).map_err(|e| e.to_string())?;
  *state.last_export_dir.lock().unwrap() = path.parent().map(Path::to_path_buf);
  Ok(Some(path.to_string_lossy().into_owned()))
}

// several exported files: choose a folder (asking before replacing), then write_bytes for each file
#[tauri::command]
async fn export_files_begin(app: AppHandle, window: WebviewWindow, names: Vec<String>) -> Result<Option<String>, String> {
  let state = app.state::<AppState>();
  let start = state.last_export_dir.lock().unwrap().clone().or_else(|| app.path().desktop_dir().ok());
  let mut d = app.dialog().file().set_title(tx(&app, "native.chooseFolder", "Choose a folder for the {n} exported files").replace("{n}", &names.len().to_string())).set_parent(&window).set_can_create_directories(true);
  if let Some(dir) = start {
    d = d.set_directory(dir);
  }
  let Some(dir) = d.blocking_pick_folder().and_then(|f| f.into_path().ok()) else { return Ok(None) };
  let existing: Vec<String> = names.iter().map(|n| base_name(n)).filter(|n| dir.join(n).exists()).collect();
  if !existing.is_empty() {
    let n = existing.len();
    let msg = if n > 1 { tx(&app, "native.replaceMany", "{n} files already exist in this folder. Replace them?").replace("{n}", &n.to_string()) } else { tx(&app, "native.replaceOne", "A file with this name already exists in this folder. Replace it?") };
    let detail = existing.iter().take(8).cloned().collect::<Vec<_>>().join("\n");
    let ok = app.dialog().message(detail).title(msg).kind(MessageDialogKind::Warning).buttons(MessageDialogButtons::OkCancelCustom(tx(&app, "native.replace", "Replace"), tx(&app, "native.cancel", "Cancel"))).parent(&window).blocking_show();
    if !ok {
      return Ok(None);
    }
  }
  *state.export_dir.lock().unwrap() = Some(dir.clone());
  *state.last_export_dir.lock().unwrap() = Some(dir.clone());
  Ok(Some(dir.to_string_lossy().into_owned()))
}

#[tauri::command]
async fn write_bytes(app: AppHandle, request: Request<'_>) -> Result<(), String> {
  let dir = app.state::<AppState>().export_dir.lock().unwrap().clone().ok_or("no export folder chosen")?;
  let path = dir.join(base_name(&header(&request, "x-name")));
  std::fs::write(path, raw_body(&request)?).map_err(|e| e.to_string())
}

/* ---------------- window state & lifecycle commands ---------------- */

#[tauri::command]
fn window_ready(app: AppHandle, window: WebviewWindow) -> Option<OpenPayload> {
  let pending = {
    let state = app.state::<AppState>();
    let mut wins = state.wins.lock().unwrap();
    let info = wins.entry(window.label().to_string()).or_default();
    info.ready = true;
    info.pending_open.take()
  };
  if !test_mode() {
    let _ = window.show();
    let _ = window.set_focus();
  }
  pending.and_then(|p| read_doc(&app, &p))
}

#[tauri::command]
fn set_menu(app: AppHandle, window: WebviewWindow, menus: Value, text_focus: bool) {
  let label = window.label().to_string();
  if let Some(i) = app.state::<AppState>().wins.lock().unwrap().get_mut(&label) {
    i.menu = Some(menus);
    i.text_focus = text_focus;
  }
  let focused = focused_label(&app);
  if focused.as_deref() == Some(label.as_str()) || focused.is_none() {
    apply_menu(&app, &label);
  }
}

// The texts of the native menus and dialogs, in the language chosen in Settings (sent again when it changes).
#[tauri::command]
fn set_strings(app: AppHandle, strings: HashMap<String, String>) {
  *app.state::<AppState>().strings.lock().unwrap() = strings;
  refresh_menu(&app);
}

#[tauri::command]
fn set_state(app: AppHandle, window: WebviewWindow, edited: bool, file_path: Option<String>, title: String, pristine: bool) {
  if let Some(i) = app.state::<AppState>().wins.lock().unwrap().get_mut(window.label()) {
    i.edited = edited;
    i.title = title.clone();
    i.pristine = pristine && i.pending_open.is_none();
  }
  let _ = window.set_title(&title);
  #[cfg(target_os = "macos")]
  set_ns_window_state(&window, edited, file_path.unwrap_or_default());
}

#[tauri::command]
fn close_ok(app: AppHandle, window: WebviewWindow) {
  force_close(&app, window.label());
}

#[tauri::command]
fn cancel_close(app: AppHandle) {
  *app.state::<AppState>().quitting.lock().unwrap() = false;
}

#[tauri::command]
fn close_window(window: WebviewWindow) {
  let _ = window.close();
}

#[tauri::command]
fn new_window(app: AppHandle) -> Result<(), String> {
  create_window(&app, None).map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn reveal(path: String) {
  #[cfg(target_os = "macos")]
  let _ = std::process::Command::new("open").arg("-R").arg(path).spawn();
  #[cfg(target_os = "windows")]
  let _ = std::process::Command::new("explorer").arg(format!("/select,{path}")).spawn();
  #[cfg(all(unix, not(target_os = "macos")))]
  let _ = std::process::Command::new("xdg-open").arg(Path::new(&path).parent().unwrap_or(Path::new("/"))).spawn();
}

// The recent documents for the page's own list, where there is no File ▸ Open Recent.
#[tauri::command]
fn recent_list(app: AppHandle) -> Vec<String> {
  let state = app.state::<AppState>();
  let list = state.recent.lock().unwrap();
  list.iter().map(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()).collect()
}

#[tauri::command]
fn open_recent(app: AppHandle, index: usize) {
  let path = app.state::<AppState>().recent.lock().unwrap().get(index).cloned();
  if let Some(p) = path {
    open_path(&app, p);
  }
}

/* ---------------- self-test (SEGMENTO_TEST=1) ---------------- */

#[tauri::command]
fn selftest_log(line: String) {
  println!("[selftest] {line}");
}

#[tauri::command]
fn selftest_info(app: AppHandle, window: WebviewWindow) -> Value {
  let menu = app.menu().map(|m| {
    m.items()
      .unwrap_or_default()
      .into_iter()
      .filter_map(|k| k.as_submenu().map(|s| {
        let items: Vec<String> = s.items().unwrap_or_default().iter().filter_map(|i| match i {
          tauri::menu::MenuItemKind::MenuItem(x) => x.text().ok(),
          tauri::menu::MenuItemKind::Check(x) => x.text().ok(),
          tauri::menu::MenuItemKind::Submenu(x) => x.text().ok().map(|t| format!("{t} ▸")),
          tauri::menu::MenuItemKind::Predefined(x) => x.text().ok().map(|t| format!("[{t}]")),
          _ => None,
        }).collect();
        serde_json::json!({ "label": s.text().unwrap_or_default(), "items": items })
      }))
      .collect::<Vec<_>>()
  });
  #[allow(unused_mut)]
  let mut ns = serde_json::json!({});
  #[cfg(target_os = "macos")]
  if let Ok(w) = window.ns_window() {
    let w = w as *mut objc2::runtime::AnyObject;
    let (edited, rep): (bool, String) = unsafe {
      let e: bool = objc2::msg_send![&*w, isDocumentEdited];
      let r: *mut objc2_foundation::NSString = objc2::msg_send![&*w, representedFilename];
      (e, if r.is_null() { String::new() } else { (*r).to_string() })
    };
    ns = serde_json::json!({ "documentEdited": edited, "representedFilename": rep });
  }
  let wins = app.state::<AppState>().wins.lock().unwrap().keys().cloned().collect::<Vec<_>>();
  serde_json::json!({ "menu": menu, "title": window.title().ok(), "window": ns, "windows": wins, "tmp": std::env::temp_dir().join(format!("segmento-selftest-{}.oc", std::process::id())) })
}

#[tauri::command]
fn selftest_open(app: AppHandle, path: String) {
  open_path(&app, PathBuf::from(path));
}

#[tauri::command]
fn selftest_raw(request: Request<'_>) -> Result<String, String> {
  Ok(format!("{} bytes, name={}", raw_body(&request)?.len(), header(&request, "x-name")))
}

#[tauri::command]
fn selftest_exit(app: AppHandle) {
  app.exit(0);
}

/* ---------------- main ---------------- */

fn main() {
  // WebKitGTK's DMABUF renderer never shows the window on machines without a suitable graphics driver
  // (virtual machines, some NVIDIA cards): the plain renderer works everywhere. SEGMENTO_DMABUF=1 keeps it.
  #[cfg(target_os = "linux")]
  if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() && std::env::var_os("SEGMENTO_DMABUF").is_none() {
    std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
  }
  let app = tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .manage(AppState::default())
    .manage(UpdateState::default())
    .invoke_handler(tauri::generate_handler![
      open_dialog, pick_image, save_document, write_document, export_file, export_files_begin, write_bytes,
      window_ready, set_menu, set_strings, set_state, close_ok, cancel_close, close_window, new_window, reveal, recent_list, open_recent,
      selftest_log, selftest_info, selftest_open, selftest_raw, selftest_exit,
      update_target, update_install, update_cancel, update_restart, open_external,
      fetch_style_page
    ])
    .on_menu_event(|app, ev| on_menu_event(app, ev.id().as_ref()))
    .on_window_event(|win, ev| match ev {
      WindowEvent::CloseRequested { api, .. } => on_close_requested(win, api),
      WindowEvent::Focused(true) => apply_menu(win.app_handle(), win.label()),
      WindowEvent::Destroyed => {
        let app = win.app_handle();
        app.state::<AppState>().wins.lock().unwrap().remove(win.label());
        let none_left = app.webview_windows().keys().all(|l| l == win.label());
        if none_left {
          if *app.state::<AppState>().quitting.lock().unwrap() || test_mode() {
            exit_or_restart(app);
          } else if MENU_BAR {
            if let Ok(m) = fallback_menu(app) {
              let _ = app.set_menu(m);
            }
          }
        }
      }
      _ => {}
    })
    .setup(|app| {
      let handle = app.handle().clone();
      load_recent(&handle);
      if MENU_BAR {
        if let Ok(m) = fallback_menu(&handle) {
          let _ = handle.set_menu(m);
        }
      }
      // documents passed on the command line (Finder opens arrive as RunEvent::Opened)
      let args: Vec<PathBuf> = std::env::args().skip(1).filter(|a| DOC_EXTS.iter().any(|e| a.to_lowercase().ends_with(&format!(".{e}")))).map(PathBuf::from).collect();
      if args.is_empty() {
        create_window(&handle, None)?;
      }
      for a in args {
        create_window(&handle, Some(std::path::absolute(&a).unwrap_or(a)))?;
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building Segmento");

  #[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
  app.run(|app, event| match event {
    #[cfg(target_os = "macos")]
    RunEvent::Opened { urls } => {
      for u in urls {
        if let Ok(p) = u.to_file_path() {
          open_path(app, p);
        }
      }
    }
    #[cfg(target_os = "macos")]
    RunEvent::Reopen { has_visible_windows, .. } => {
      if !has_visible_windows && app.webview_windows().is_empty() {
        let _ = create_window(app, None);
      }
    }
    // closing the last window keeps the app running, as Mac document apps do; elsewhere it ends the app
    #[cfg(target_os = "macos")]
    RunEvent::ExitRequested { api, code, .. } => {
      if code.is_none() && !*app.state::<AppState>().quitting.lock().unwrap() && !test_mode() {
        api.prevent_exit();
      }
    }
    _ => {}
  });
}

#[cfg(test)]
mod tests {
  #[test]
  fn zips_a_package_folder() {
    let dir = std::path::PathBuf::from(std::env::var("PKG_DIR").unwrap_or_else(|_| ".".into()));
    let out = std::path::PathBuf::from(std::env::var("PKG_OUT").unwrap_or_else(|_| std::env::temp_dir().join("pkg.zip").to_string_lossy().into_owned()));
    std::fs::write(&out, super::zip_folder(&dir).unwrap()).unwrap();
  }
}
