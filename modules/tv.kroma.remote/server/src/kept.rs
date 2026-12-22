//! A value kept as JSON in the module's folder, so a restart finds it again.

use std::fs;
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::Serialize;

pub(crate) fn read<T: DeserializeOwned>(file: &Path) -> Option<T> {
    serde_json::from_slice(&fs::read(file).ok()?).ok()
}

pub(crate) fn keep<T: Serialize>(file: &Path, value: &T) {
    let Ok(bytes) = serde_json::to_vec(value) else {
        return;
    };
    if let Some(folder) = file.parent() {
        let _ = fs::create_dir_all(folder);
    }
    let _ = fs::write(file, bytes);
}

pub(crate) fn forget(file: &Path) {
    let _ = fs::remove_file(file);
}

#[cfg(test)]
mod tests {
    use kroma::host::HostCtx;
    use kroma::testing::StubHost;

    use super::*;

    #[test]
    fn a_kept_value_is_read_back_until_it_is_forgotten() {
        let host = StubHost::new();
        let file = host.data_dir().join("new-folder/kept.json");

        keep(&file, &["router"]);
        let read_back = read(&file);
        forget(&file);

        assert_eq!(read_back, Some(["router".to_string()]));
        assert_eq!(read::<[String; 1]>(&file), None);
    }

    #[test]
    fn a_file_that_holds_something_else_reads_as_none() {
        let host = StubHost::new();
        let file = host.data_dir().join("kept.json");
        fs::write(&file, b"{\"control\":1}").unwrap();

        assert_eq!(read::<[String; 1]>(&file), None);
    }
}
