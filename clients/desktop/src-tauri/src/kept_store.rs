//! A copy of what the page stores, for the native app that takes this one's place.

use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::Path;

use tauri::Manager;

const FILE: &str = "page-store.json";

/// Writes the entries of the page's store in the app's data directory, which on every system
/// stands beside the native app's own.
#[tauri::command]
pub fn keep_store(app: tauri::AppHandle, entries: String) -> Result<(), String> {
    let directory = app
        .path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())?;
    write(&directory, &entries).map_err(|error| error.to_string())
}

fn write(directory: &Path, entries: &str) -> io::Result<()> {
    fs::create_dir_all(directory)?;
    let part = directory.join(format!("{FILE}.part"));
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options.open(&part)?.write_all(entries.as_bytes())?;
    fs::rename(part, directory.join(FILE))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_newest_entries() {
        let directory =
            std::env::temp_dir().join(format!("kroma-kept-store-{}", std::process::id()));

        write(&directory, r#"{"kroma.session":"one"}"#).unwrap();
        write(&directory, "{}").unwrap();

        assert_eq!(fs::read_to_string(directory.join(FILE)).unwrap(), "{}");
        assert_eq!(fs::read_dir(&directory).unwrap().count(), 1);
        fs::remove_dir_all(directory).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn lets_nobody_else_read_them() {
        use std::os::unix::fs::PermissionsExt;
        let directory =
            std::env::temp_dir().join(format!("kroma-kept-store-mode-{}", std::process::id()));

        write(&directory, "{}").unwrap();

        let mode = fs::metadata(directory.join(FILE))
            .unwrap()
            .permissions()
            .mode();
        assert_eq!(mode & 0o777, 0o600);
        fs::remove_dir_all(directory).unwrap();
    }
}
