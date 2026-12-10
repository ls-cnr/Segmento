// Opens bench.html in a WebView served through tauri:// (as Segmento does), waits for the page to report the
// benchmark results, prints them and exits. A watchdog ends the run after 120 s.
use tauri::{WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
fn report(app: tauri::AppHandle, json: String) {
  println!("BENCH-RESULT {json}");
  app.exit(0);
}

fn main() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![report])
    .setup(|app| {
      WebviewWindowBuilder::new(app, "bench", WebviewUrl::App("bench.html".into()))
        .title("Segmento — prototipo fase 0")
        .inner_size(900.0, 520.0)
        .build()?;
      std::thread::spawn(|| { std::thread::sleep(std::time::Duration::from_secs(120)); eprintln!("watchdog: no result"); std::process::exit(2); });
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("tauri");
}
