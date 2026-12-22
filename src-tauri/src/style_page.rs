// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
//
// «Import from…» of the styles (js/style-import.js): the page of a Typespiration design, which the site does not let
// other pages read. Only that site, only https; the page is read as text and nothing in it runs. It uses the system's
// curl (part of macOS, Windows 10 and most Linux systems).
use std::process::Command;

const SITE: &str = "https://typespiration.com/design/";

fn allowed(url: &str) -> bool {
  url.strip_prefix(SITE).map_or(false, |rest| {
    let slug = rest.trim_end_matches('/');
    !slug.is_empty() && slug.len() < 120 && slug.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
  })
}

#[tauri::command]
pub async fn fetch_style_page(url: String) -> Result<String, String> {
  if !allowed(&url) {
    return Err("refused address".into());
  }
  tauri::async_runtime::spawn_blocking(move || {
    let mut curl = Command::new("curl");
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut curl, 0x0800_0000); // CREATE_NO_WINDOW
    let out = curl
      .args(["-q", "-sSfL", "--proto", "=https", "--proto-redir", "=https", "--max-redirs", "3", "--max-time", "15", "--max-filesize", "4000000", "--", &url])
      .output()
      .map_err(|e| e.to_string())?;
    if !out.status.success() {
      return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
  })
  .await
  .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
  use super::allowed;

  #[test]
  fn only_design_pages() {
    assert!(allowed("https://typespiration.com/design/the-getaway/"));
    for bad in ["http://typespiration.com/design/a/", "https://typespiration.com.evil.org/design/a/", "https://typespiration.com/design/", "https://typespiration.com/design/../x", "https://typespiration.com/design/a?b=c"] {
      assert!(!allowed(bad), "{bad}");
    }
  }
}
