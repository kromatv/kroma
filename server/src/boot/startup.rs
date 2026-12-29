//! The first few seconds: what the process reports about itself, and opening
//! the database (core schema plus every module's).

use anyhow::Context;
use kroma_config::Config;
use kroma_db as db;
use kroma_engine::infra;
use kroma_engine::infra::probe::Ffprobe;
use kroma_engine::services::settings::{set_build_info, Build};
use tracing::{info, warn};

/// Settle the TLS provider, refuse every outbound call the egress gate has not
/// ruled on, before anything can make one, and have TMDB lookups keep their
/// connections.
pub fn outbound() {
    kroma_tls::install_crypto_provider();
    kroma_http::egress::require_gate();
    infra::metadata::kept::install();
}

/// Log what this build is and where it runs.
pub fn announce(config: &Config) {
    kroma_engine::process_started();
    let (host, port, media_dirs) = (&config.host, config.port, config.media_dirs.len());
    let db = config.db_path();
    info!(%host, port, media_dirs, db = %db.display(), "starting KROMA server");
}

/// Log which of the programs this server runs answer: `ffprobe`, which decides
/// how much metadata the scan can extract, and the `curl` TMDB is asked with.
/// Blocking while each one answers: the port opens without waiting for it.
pub fn look_for_programs(config: &Config, ffprobe: &Ffprobe) {
    say_whether_ffprobe_answers(ffprobe);
    let _ = config.tmdb_api_key.as_ref().map(|_| say_whether_tmdb_answers(&config.tmdb_language));
}

/// Tell the engine which build it runs in. Only the binary knows: the engine
/// crate's own `CARGO_PKG_VERSION` is a stale 0.1.0.
pub fn name_this_build() {
    set_build_info(Build {
        version: crate::VERSION,
        commit: env!("KROMA_GIT_HASH"),
        built: env!("KROMA_BUILD_DATE"),
        target: env!("KROMA_BUILD_TARGET"),
        number: crate::BUILD.trim().parse().unwrap_or(0),
    });
}

fn say_whether_ffprobe_answers(ffprobe: &Ffprobe) {
    if ffprobe.is_available() {
        info!("ffprobe detected: full metadata extraction enabled");
    } else {
        warn!("ffprobe not found: metadata will be inferred from file extensions");
    }
}

fn say_whether_tmdb_answers(language: &str) {
    if kroma_http::curl_available() {
        info!(%language, "TMDB enrichment enabled");
    } else {
        warn!("KROMA_TMDB_API_KEY is set but `curl` was not found; TMDB enrichment disabled");
    }
}

/// Open the database and bring its schema up to date. The copy kept from before an
/// upgrade may still have to reach the disk.
pub fn open_db(config: &Config) -> anyhow::Result<(db::Pool, Option<db::Draft>)> {
    db::init_at_once(&config.db_path()).context("failed to initialise database")
}

/// The command `go-back`: leave the database as this build can open it, after a
/// later one that is given up.
pub fn go_back(config: &Config) -> anyhow::Result<()> {
    let version = db::come_back(&config.db_path()).context("the database stays as it is")?;
    let copy = version.map(|version| format!("the database is back at the copy of version {version}"));
    println!("{}", copy.as_deref().unwrap_or("this build reads the database as it is"));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config_in(dir: &std::path::Path) -> Config {
        Config {
            data_dir: dir.to_path_buf(),
            ..Config::default()
        }
    }

    #[test]
    fn a_first_boot_creates_an_empty_database_in_the_data_folder() {
        let dir = kroma_testing::temp_dir("boot-open-db");
        let config = config_in(dir.path());

        let (pool, _) = open_db(&config).unwrap();

        assert!(config.db_path().starts_with(dir.path()));
        assert!(config.db_path().is_file());
        assert_eq!(db::counts(&pool).unwrap(), (0, 0, 0));
    }

    #[test]
    fn the_next_boot_opens_what_the_last_one_wrote() {
        let dir = kroma_testing::temp_dir("boot-open-db-again");
        let config = config_in(dir.path());
        let (first, _) = open_db(&config).unwrap();
        db::create_user(&first, "ana@test.dev", "ana", "x", &[]).unwrap();
        drop(first);

        let (pool, _) = open_db(&config).unwrap();

        assert_eq!(db::user_count(&pool).unwrap(), 1);
    }

    #[test]
    fn going_back_leaves_a_database_this_build_reads() {
        let dir = kroma_testing::temp_dir("boot-go-back");
        let config = config_in(dir.path());
        let (pool, _) = open_db(&config).unwrap();
        db::create_user(&pool, "ana@test.dev", "ana", "x", &[]).unwrap();
        drop(pool);

        go_back(&config).unwrap();

        assert_eq!(db::user_count(&open_db(&config).unwrap().0).unwrap(), 1);
    }

    #[test]
    fn a_data_folder_that_cannot_hold_a_database_stops_the_boot() {
        let dir = kroma_testing::temp_dir("boot-open-db-refused");
        let in_the_way = dir.path().join("a-file");
        std::fs::write(&in_the_way, "not a folder").unwrap();

        let refused = open_db(&config_in(&in_the_way)).map(drop).unwrap_err();

        assert_eq!(refused.to_string(), "failed to initialise database");
    }
}
