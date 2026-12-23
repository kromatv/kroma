//! The first few seconds: what the process reports about itself, and opening
//! the database (core schema plus every module's).

use anyhow::Context;
use kroma_config::Config;
use kroma_db as db;
use kroma_engine::infra;
use tracing::{info, warn};

/// Settle the TLS provider, refuse every outbound call the egress gate has not
/// ruled on, before anything can make one, and have TMDB lookups keep their
/// connections.
pub fn outbound() {
    kroma_tls::install_crypto_provider();
    kroma_http::egress::require_gate();
    infra::metadata::kept::install();
}

/// Log what this build is and what it found, and report whether `ffprobe` is
/// available (which decides how much metadata the scan can extract).
pub fn announce(config: &Config) -> bool {
    kroma_engine::process_started();
    name_this_build();
    info!(
        host = %config.host,
        port = config.port,
        media_dirs = config.media_dirs.len(),
        db = %config.db_path().display(),
        "starting KROMA server"
    );
    let ffprobe_available = found_ffprobe();
    if config.tmdb_api_key.is_some() {
        say_whether_tmdb_answers(&config.tmdb_language);
    }
    ffprobe_available
}

// Only the binary knows the released version; the engine crate's own
// CARGO_PKG_VERSION is a stale 0.1.0.
fn name_this_build() {
    kroma_engine::services::settings::set_build_info(
        crate::VERSION,
        env!("KROMA_GIT_HASH"),
        env!("KROMA_BUILD_DATE"),
        env!("KROMA_BUILD_TARGET"),
        crate::BUILD,
    );
}

fn found_ffprobe() -> bool {
    let available = infra::probe::ffprobe_available();
    if available {
        info!("ffprobe detected: full metadata extraction enabled");
    } else {
        warn!("ffprobe not found: metadata will be inferred from file extensions");
    }
    available
}

fn say_whether_tmdb_answers(language: &str) {
    if kroma_http::curl_available() {
        info!(%language, "TMDB enrichment enabled");
    } else {
        warn!("KROMA_TMDB_API_KEY is set but `curl` was not found; TMDB enrichment disabled");
    }
}

/// Open the database and bring every schema up to date. The module migrations
/// must land before anything reads their tables.
pub fn open_db(config: &Config) -> anyhow::Result<db::Pool> {
    let pool = db::init(&config.db_path()).context("failed to initialise database")?;
    let conn = pool
        .get()
        .context("failed to get a db connection for module schema")?;
    for migration in kroma_module_kernel::module_migrations() {
        db::apply_migrations(&conn, migration).context("failed to apply module schema")?;
    }
    drop(conn);
    Ok(pool)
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

        let pool = open_db(&config).unwrap();

        assert!(config.db_path().starts_with(dir.path()));
        assert!(config.db_path().is_file());
        assert_eq!(db::counts(&pool).unwrap(), (0, 0, 0));
    }

    #[test]
    fn the_next_boot_opens_what_the_last_one_wrote() {
        let dir = kroma_testing::temp_dir("boot-open-db-again");
        let config = config_in(dir.path());
        let first = open_db(&config).unwrap();
        db::create_user(&first, "ana@test.dev", "ana", "x", &[]).unwrap();
        drop(first);

        let pool = open_db(&config).unwrap();

        assert_eq!(db::user_count(&pool).unwrap(), 1);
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
