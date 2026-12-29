//! Where the folders a module may hold are on this machine: the libraries, the
//! folders the operator named for downloads, and what holds the server itself.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use kroma_config::Config;
use kroma_engine::state::SharedState;
use kroma_module_host::HostCtx;
use kroma_module_supervisor::{FolderRoots, Folders};

const DOWNLOAD_FOLDERS: &str = "downloadFolders";
const RECYCLE_BIN: &str = "acqRecycleBin";

/// The folder roots the supervisor grants from, read again each time a module
/// starts.
pub fn folder_roots(state: &SharedState) -> FolderRoots {
    FolderRoots {
        media: media_roots(state),
        downloads: download_folders(state),
        server_dirs: server_dirs(&state.config),
    }
}

fn media_roots(state: &SharedState) -> Folders {
    let state = state.clone();
    Arc::new(move || {
        let mut roots: Vec<PathBuf> = HostCtx::library_folders(&*state)
            .into_iter()
            .flat_map(|library| library.folders)
            .map(PathBuf::from)
            .collect();
        roots.sort();
        roots.dedup();
        roots
    })
}

fn named_folders(listed: &str) -> impl Iterator<Item = PathBuf> + '_ {
    listed
        .split([',', '\n'])
        .map(str::trim)
        .filter(|folder| !folder.is_empty())
        .map(PathBuf::from)
}

fn download_folders(state: &SharedState) -> Folders {
    let state = state.clone();
    Arc::new(move || {
        let listed = state.settings.get_str(DOWNLOAD_FOLDERS);
        let bin = state.settings.get_str(RECYCLE_BIN);
        named_folders(&listed).chain(named_folders(&bin)).collect()
    })
}

fn server_dirs(config: &Config) -> Vec<PathBuf> {
    let binary = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf));
    [
        config.self_update_dir.clone(),
        config.update_dir.clone(),
        config.web_dir.clone(),
        binary,
    ]
    .into_iter()
    .flatten()
    .collect()
}

#[cfg(test)]
mod tests {
    use kroma_engine::services::settings::{LibraryDef, set_library_defs};
    use serde_json::json;

    use super::*;
    use crate::api::test_support::{store_settings, test_app};

    fn library(id: &str, folders: &[&str]) -> LibraryDef {
        LibraryDef {
            id: id.into(),
            name: id.into(),
            kind: "movies".into(),
            folders: folders.iter().map(ToString::to_string).collect(),
            auto_scan: true,
            languages: Default::default(),
        }
    }

    fn paths<const N: usize>(named: [&str; N]) -> Vec<PathBuf> {
        named.map(PathBuf::from).to_vec()
    }

    #[test]
    fn folders_are_read_from_a_comma_or_line_separated_list() {
        let listed = "/volume1/downloads, /mnt/torrents\n\n /srv/incoming ,";

        let folders: Vec<PathBuf> = named_folders(listed).collect();

        assert_eq!(
            folders,
            paths(["/volume1/downloads", "/mnt/torrents", "/srv/incoming"])
        );
    }

    #[test]
    fn a_folder_two_libraries_share_is_one_media_root() {
        let t = test_app();
        let libraries = [
            library("lib-series", &["/media/series", "/media/shared"]),
            library("lib-films", &["/media/films", "/media/shared"]),
        ];
        set_library_defs(&t.state.settings, &t.state.db, &libraries);

        let roots = (folder_roots(&t.state).media)();

        assert_eq!(
            roots,
            paths(["/media/films", "/media/series", "/media/shared"])
        );
    }

    #[test]
    fn a_folder_named_after_the_roots_were_handed_over_is_read_too() {
        let t = test_app();
        let downloads = folder_roots(&t.state).downloads;
        let before = downloads();

        store_settings(
            &t,
            &[
                (DOWNLOAD_FOLDERS, json!("/mnt/torrents")),
                (RECYCLE_BIN, json!("/mnt/bin")),
            ],
        );

        assert_eq!(before, paths([]));
        assert_eq!(downloads(), paths(["/mnt/torrents", "/mnt/bin"]));
    }

    #[test]
    fn what_holds_the_server_is_its_updates_its_pages_and_its_binary() {
        let config = Config {
            self_update_dir: Some("/srv/releases".into()),
            update_dir: None,
            web_dir: Some("/srv/web".into()),
            ..Config::default()
        };
        let binary = std::env::current_exe().unwrap();

        let dirs = server_dirs(&config);

        let binary_dir = binary.parent().unwrap().to_path_buf();
        assert_eq!(
            dirs,
            ["/srv/releases".into(), "/srv/web".into(), binary_dir]
        );
    }
}
