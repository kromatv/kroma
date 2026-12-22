use std::path::{Path, PathBuf};

use anyhow::Result;
use serde_json::{Value, json};

use kroma::db::testing::temp_pool;
use kroma::host::testing::StubHost;
use kroma::host::{HostStorage, LibraryFolders};
use kroma::point::Contract;
use kroma::testing::Fake;

use crate::import::download::import_download;
use crate::points::torrents::DownloadRow;

pub(super) const MATRIX: u64 = 603;
pub(super) const COURT: u64 = 9001;

/// A download folder, a film library and a series library on disk, over a
/// catalogue that knows The Matrix and The Court.
pub(super) struct Stage {
    root: kroma::testing::TempDir,
    host: StubHost,
}

impl Stage {
    pub(super) fn new(tag: &str) -> Self {
        let root = kroma::testing::temp_dir(&format!("import-{tag}"));
        let pool = temp_pool(&format!("import-{tag}"));
        pool.get()
            .unwrap()
            .execute_batch(&format!(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES
                     ('films','Films','movies','/f','t'), ('series','Series','shows','/s','t');
                 INSERT INTO items (id,kind,title,container,library,added_at)
                     VALUES ('matrix','movie','The Matrix','mkv','films','t');
                 INSERT INTO shows (id,library,title,added_at) VALUES ('court','series','The Court','t');
                 INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at)
                     VALUES ('item','matrix',{MATRIX},0), ('show','court',{COURT},0);"
            ))
            .unwrap();
        let host = StubHost::with_core(pool).with_libraries(vec![
            library(root.path(), "films", "Films", "movies"),
            library(root.path(), "series", "Series", "shows"),
        ]);
        crate::rules::schema::install(host.store());
        Self { root, host }
    }

    pub(super) fn with_setting(self, key: &str, value: Value) -> Self {
        Self {
            host: self.host.with_setting(key, value),
            ..self
        }
    }

    pub(super) fn with_libraries(self, libraries: Vec<LibraryFolders>) -> Self {
        Self {
            host: self.host.with_libraries(libraries),
            ..self
        }
    }

    pub(super) fn with_recycle_bin(self) -> Self {
        let bin = self.path("bin");
        self.with_setting("acqRecycleBin", json!(bin))
    }

    pub(super) async fn served_by<C: Contract>(self, peer: Fake<C>) -> Self {
        Self {
            host: peer.serve(self.host).await,
            ..self
        }
    }

    pub(super) fn host(&self) -> &StubHost {
        &self.host
    }

    pub(super) fn path(&self, relative: &str) -> PathBuf {
        self.root.path().join(relative)
    }

    /// Writes a file whose body is its own path, so a test can tell where the
    /// bytes it finds later came from.
    pub(super) fn holds(&self, relative: &str) -> &Self {
        let path = self.path(relative);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, relative).unwrap();
        self
    }

    pub(super) fn holds_film(&self, relative: &str) -> &Self {
        self.holds(relative).catalogues("matrix", relative)
    }

    pub(super) fn holds_episode(&self, relative: &str, season: u32, episode: u32) -> &Self {
        let id = format!("court-{season}-{episode}");
        self.run(&format!(
            "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at)
                 VALUES ('{id}','episode','E','mkv','series','court',{season},{episode},'t')"
        ));
        self.holds(relative).catalogues(&id, relative)
    }

    pub(super) fn run(&self, sql: &str) {
        self.host.db().get().unwrap().execute_batch(sql).unwrap();
    }

    pub(super) fn import(&self, row: &DownloadRow) -> Result<Vec<String>> {
        import_download(&self.host, row)
    }

    /// Every file under `folder`, as its path there and the path its bytes were
    /// first written at.
    pub(super) fn files(&self, folder: &str) -> Vec<(String, String)> {
        let folder = self.path(folder);
        walkdir::WalkDir::new(&folder)
            .sort_by_file_name()
            .into_iter()
            .flatten()
            .filter(|entry| entry.file_type().is_file())
            .map(|entry| (relative_to(&folder, entry.path()), read(entry.path())))
            .collect()
    }

    fn catalogues(&self, item: &str, relative: &str) -> &Self {
        let path = canonical(&self.path(relative));
        self.run(&format!(
            "INSERT INTO files (id,item_id,abs_path,container) VALUES ('{path}','{item}','{path}','mkv')"
        ));
        self
    }
}

pub(super) fn library(root: &Path, folder: &str, name: &str, kind: &str) -> LibraryFolders {
    LibraryFolders {
        id: folder.into(),
        kind: kind.into(),
        name: name.into(),
        folders: vec![root.join(folder).to_string_lossy().into_owned()],
    }
}

pub(super) fn film(stage: &Stage, download: &str) -> DownloadRow {
    DownloadRow {
        id: "d1".into(),
        kind: "movie".into(),
        tmdb_id: MATRIX,
        title: Some("The Matrix".into()),
        year: Some(1999),
        release_title: download.into(),
        save_path: Some(stage.path("downloads").join(download).display().to_string()),
        ..Default::default()
    }
}

pub(super) fn series(stage: &Stage, kind: &str, download: &str) -> DownloadRow {
    DownloadRow {
        kind: kind.into(),
        tmdb_id: COURT,
        title: Some("The Court".into()),
        year: Some(2026),
        ..film(stage, download)
    }
}

pub(super) fn landed(files: &[(&str, &str)]) -> Vec<(String, String)> {
    files
        .iter()
        .map(|(at, from)| ((*at).to_string(), (*from).to_string()))
        .collect()
}

/// The path the catalogue and the import both know a file by.
pub(super) fn canonical(path: &Path) -> String {
    crate::import::canonical::canonical(path.to_str().unwrap())
}

fn relative_to(folder: &Path, path: &Path) -> String {
    path.strip_prefix(folder)
        .unwrap()
        .to_string_lossy()
        .into_owned()
}

fn read(path: &Path) -> String {
    std::fs::read_to_string(path).unwrap()
}
