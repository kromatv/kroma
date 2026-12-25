//! A server with two libraries on a real disk: a film, and a show of three
//! episodes. Two accounts, `ana` and `ben`, and nobody has watched anything.

use std::path::PathBuf;

use kroma::db::testing::{grant_from_manifest, temp_pool, TempPool};
use kroma::db::Pool;
use kroma::host::LibraryFolders;
use kroma::prelude::*;
use kroma::primitives::{iso8601_of_secs, now_ms};
use kroma::testing::{temp_dir, StubHost, TempDir, TestApp};
use serde_json::{json, Value};

use crate::{removals, CleanupModule};

pub const ALIEN: &str = "alien";
pub const PILOT: &str = "lost-1-1";
pub const SECOND: &str = "lost-1-2";
pub const THIRD: &str = "lost-2-1";
const RUNTIME_MS: i64 = 6_000_000;
const SECS_A_DAY: i64 = 24 * 60 * 60;

const CATALOG: &str = "
    INSERT INTO users (id,email,username,password_hash,created_at) VALUES
        ('ana','ana@example.org','ana','h','now'), ('ben','ben@example.org','ben','h','now');
    INSERT INTO libraries (id,name,kind,path,added_at) VALUES
        ('films','Films','movies','/x','now'), ('shows','Shows','shows','/y','now');
    INSERT INTO shows (id,library,title,year,added_at) VALUES ('lost','shows','Lost',2004,'now');
    INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,poster_url,updated_at) VALUES
        ('item','alien',348,'/api/images/alien.webp',0), ('show','lost',4607,NULL,0);";

const MANIFEST: &str = include_str!("../../../module.json");

pub struct House {
    pub app: TestApp,
    /// The core database as the server itself holds it. The module reads the
    /// same one through what its manifest was granted.
    pub catalog: Pool,
    dir: TempDir,
}

impl House {
    pub fn new() -> Self {
        Self::with(|host, _| host)
    }

    /// A house whose host `change` finishes, from the folder everything is in.
    pub fn with(change: impl FnOnce(StubHost, &TempDir) -> StubHost) -> Self {
        let dir = temp_dir("cleanup");
        let at = |name: &str| dir.path().join(name).to_string_lossy().into_owned();
        for folder in [
            "films/Alien (1979)",
            "shows/Lost/S01",
            "shows/Lost/S02",
            "bin",
        ] {
            std::fs::create_dir_all(dir.path().join(folder)).unwrap();
        }
        let library = |id: &str, name: &str, kind: &str| LibraryFolders {
            id: id.into(),
            kind: kind.into(),
            name: name.into(),
            folders: vec![at(id)],
        };
        let core = temp_pool("cleanup");
        let granted = core.scoped("tv.kroma.cleanup", &grant_from_manifest(MANIFEST));
        let (catalog, beside) = core.into_parts();
        let host = StubHost::with_core(TempPool::over(granted, beside))
            .with_setting("acqRecycleBin", json!(at("bin")))
            .with_libraries(vec![
                library("films", "Films", "movies"),
                library("shows", "Shows", "shows"),
            ]);
        let app = TestApp::with_host(CleanupModule, change(host, &dir));
        let admin = User::fixture().with(Permission::SettingsManage);
        let house = Self {
            app: app.signed_in(admin),
            catalog,
            dir,
        };
        house.core(CATALOG);
        house.film(ALIEN, "Alien (1979)/Alien.mkv");
        house.episode(PILOT, (1, 1, None));
        house.episode(SECOND, (1, 2, None));
        house.episode(THIRD, (2, 1, None));
        house
    }

    pub fn core(&self, sql: &str) {
        let conn = self.catalog.get().unwrap();
        conn.execute_batch(sql).unwrap();
    }

    pub fn at(&self, name: &str) -> PathBuf {
        self.dir.path().join(name)
    }

    pub fn film(&self, id: &str, path: &str) {
        self.core(&format!(
            "INSERT INTO items (id,kind,title,year,duration_ms,container,library,added_at) \
             VALUES ('{id}','movie','{id}',1979,{RUNTIME_MS},'mkv','films','now')"
        ));
        self.file(id, &format!("films/{path}"));
    }

    pub fn episode(&self, id: &str, (season, episode, end): (u32, u32, Option<u32>)) {
        let end = end.map_or("NULL".to_string(), |end| end.to_string());
        self.core(&format!(
            "INSERT INTO items (id,kind,title,duration_ms,container,library,show_id,show_title,\
                                season,episode,episode_end,added_at) \
             VALUES ('{id}','episode','{id}',{RUNTIME_MS},'mkv','shows','lost','Lost',\
                     {season},{episode},{end},'now')"
        ));
        self.file(id, &format!("shows/Lost/S0{season}/{id}.mkv"));
    }

    /// A file of ten bytes for `item`, on the disk and in the catalog.
    pub fn file(&self, item: &str, name: &str) {
        let path = self.at(name);
        std::fs::write(&path, "0123456789").unwrap();
        self.core(&format!(
            "INSERT INTO files (id,item_id,abs_path,size) VALUES ('{name}','{item}','{}',10)",
            path.display()
        ));
    }

    pub fn watched(&self, who: &str, item: &str, days_ago: i64) {
        self.core(&format!(
            "INSERT OR REPLACE INTO watched VALUES ('{who}','{item}','{}')",
            day(days_ago)
        ));
    }

    pub fn stopped(&self, who: &str, item: &str, (percent, days_ago): (i64, i64)) {
        self.core(&format!(
            "INSERT INTO progress VALUES ('{who}','{item}',{},{RUNTIME_MS},'{}')",
            RUNTIME_MS / 100 * percent,
            day(days_ago)
        ));
    }

    pub fn saved(&self, who: &str, what: &str) {
        self.core(&format!(
            "INSERT INTO my_list VALUES ('{who}','{what}','{}')",
            day(400)
        ));
    }

    pub async fn rule(&self, library: &str, days: i64) {
        self.app
            .put(
                &format!("/rules/{library}"),
                json!({ "days": days, "paused": false }),
            )
            .await
            .expect(204);
    }

    pub async fn proposals(&self) -> Value {
        self.app.get("/proposals").await.expect(200).json()
    }

    pub async fn bin(&self) -> Value {
        self.app.get("/bin").await.expect(200).json()
    }

    /// The items the list proposes.
    pub async fn proposed(&self) -> Vec<String> {
        let listed = self.proposals().await;
        let titles = listed.as_array().unwrap().iter();
        titles
            .map(|one| one["title"]["item"].as_str().unwrap().to_string())
            .collect()
    }

    /// Confirms `items`, and does what was asked.
    pub async fn remove(&self, items: &[&str]) {
        self.app
            .post("/removals", json!({ "items": items }))
            .await
            .expect(200);
        self.work().await;
    }

    pub async fn work(&self) {
        self.app.run_job(removals::WORK).await.unwrap();
    }

    pub async fn removals(&self) -> Value {
        self.app.get("/removals").await.expect(200).json()
    }

    pub async fn put_back(&self, removal: &Value) {
        self.app
            .post(&format!("/removals/{}/back", removal["id"]), json!({}))
            .await
            .expect(204);
        self.work().await;
    }

    /// How many times the library was to be read again.
    pub fn scans(&self) -> usize {
        let jobs = self.app.host().jobs();
        jobs.iter()
            .filter(|(job, _)| *job == "library.scan")
            .count()
    }

    /// The files in the bin, by name.
    pub fn binned(&self) -> Vec<String> {
        let days = std::fs::read_dir(self.at("bin")).unwrap().flatten();
        let mut names: Vec<String> = days
            .flat_map(|day| std::fs::read_dir(day.path()).unwrap().flatten())
            .map(|file| file.file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }
}

fn day(days_ago: i64) -> String {
    iso8601_of_secs(now_ms() / 1000 - days_ago * SECS_A_DAY - 60)
}
