use anyhow::{Context, Result};
use kroma::db::Pool;
use kroma::domain::RequestKind;
use kroma_scene::{CustomFormat, QualityProfile, Sizes};
use rusqlite::params;
use serde::de::DeserializeOwned;

pub(super) const SEEDED: &str = "seeded";
pub(super) const SIZES: &str = "sizes";
pub(super) const DEFAULT_PROFILE: &str = "default_profile";

const SETTING: &str = "SELECT value FROM rule_settings WHERE key = ?1";

pub fn setting(pool: &Pool, key: &str) -> Result<Option<String>> {
    pool.query_optional(SETTING, params![key], |r| r.get(0))
}

const SET_SETTING: &str = "INSERT INTO rule_settings (key, value) VALUES (?1, ?2) \
    ON CONFLICT(key) DO UPDATE SET value = excluded.value";

pub fn set_setting(pool: &Pool, key: &str, value: &str) -> Result<()> {
    pool.write(SET_SETTING, params![key, value])
}

const PROFILES: &str = "SELECT body FROM quality_profiles ORDER BY updated_at, id";

pub(super) fn profiles(pool: &Pool) -> Result<Vec<QualityProfile>> {
    readable_bodies(pool, PROFILES)
}

const SAVE_PROFILE: &str = "INSERT INTO quality_profiles (id, body, updated_at) VALUES (?1, ?2, ?3) \
    ON CONFLICT(id) DO UPDATE SET body = excluded.body";

pub fn save_profile(pool: &Pool, profile: &QualityProfile, now_ms: i64) -> Result<()> {
    let body = serde_json::to_string(profile)?;
    pool.write(SAVE_PROFILE, params![profile.id, body, now_ms])
}

/// Removes a profile; titles that named it fall back to the default.
pub fn delete_profile(pool: &Pool, id: &str) -> Result<bool> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    tx.execute(
        "DELETE FROM title_profiles WHERE profile_id = ?1",
        params![id],
    )?;
    let removed = tx.execute("DELETE FROM quality_profiles WHERE id = ?1", params![id])?;
    tx.commit()?;
    Ok(removed > 0)
}

const FORMATS: &str = "SELECT body FROM custom_formats ORDER BY position, id";

pub(super) fn formats(pool: &Pool) -> Result<Vec<CustomFormat>> {
    readable_bodies(pool, FORMATS)
}

fn readable_bodies<T: DeserializeOwned>(pool: &Pool, sql: &str) -> Result<Vec<T>> {
    let bodies: Vec<String> = pool.query_map(sql, [], |r| r.get(0))?;
    Ok(bodies
        .iter()
        .filter_map(|body| serde_json::from_str(body).ok())
        .collect())
}

pub fn save_format(pool: &Pool, format: &CustomFormat, now_ms: i64) -> Result<()> {
    let conn = pool.get()?;
    let next: i64 = conn.query_row(
        "SELECT COALESCE(MAX(position), -1) + 1 FROM custom_formats",
        [],
        |r| r.get(0),
    )?;
    conn.execute(
        "INSERT INTO custom_formats (id, body, position, updated_at) VALUES (?1, ?2, ?3, ?4) \
         ON CONFLICT(id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at",
        params![format.id, serde_json::to_string(format)?, next, now_ms],
    )?;
    Ok(())
}

pub fn delete_format(pool: &Pool, id: &str) -> Result<bool> {
    Ok(pool.execute("DELETE FROM custom_formats WHERE id = ?1", params![id])? > 0)
}

pub(super) fn sizes(pool: &Pool) -> Result<Option<Sizes>> {
    setting(pool, SIZES)?
        .map(|body| serde_json::from_str(&body).context("stored size limits do not parse"))
        .transpose()
}

pub fn save_sizes(pool: &Pool, sizes: &Sizes) -> Result<()> {
    set_setting(pool, SIZES, &serde_json::to_string(sizes)?)
}

const TITLE_PROFILE: &str =
    "SELECT profile_id FROM title_profiles WHERE kind = ?1 AND tmdb_id = ?2";

pub fn title_profile(pool: &Pool, kind: RequestKind, tmdb_id: u64) -> Result<Option<String>> {
    pool.query_optional(TITLE_PROFILE, params![kind.as_str(), tmdb_id as i64], |r| {
        r.get(0)
    })
}

const NAME_TITLE_PROFILE: &str = "INSERT INTO title_profiles (kind, tmdb_id, profile_id) VALUES (?1, ?2, ?3) \
    ON CONFLICT(kind, tmdb_id) DO UPDATE SET profile_id = excluded.profile_id";

const CLEAR_TITLE_PROFILE: &str = "DELETE FROM title_profiles WHERE kind = ?1 AND tmdb_id = ?2";

/// Names the profile a title is judged by; `None` puts it back on the default.
pub fn set_title_profile(
    pool: &Pool,
    kind: RequestKind,
    tmdb_id: u64,
    profile_id: Option<&str>,
) -> Result<()> {
    match profile_id {
        Some(id) => pool.write(
            NAME_TITLE_PROFILE,
            params![kind.as_str(), tmdb_id as i64, id],
        ),
        None => pool.write(CLEAR_TITLE_PROFILE, params![kind.as_str(), tmdb_id as i64]),
    }
}

const RECORD_RELEASE: &str = "INSERT INTO file_releases (abs_path, release_title, imported_at) VALUES (?1, ?2, ?3) \
    ON CONFLICT(abs_path) DO UPDATE SET release_title = excluded.release_title, \
        imported_at = excluded.imported_at";

/// Remembers the release name an import placed a file under.
pub fn record_release(pool: &Pool, abs_path: &str, release_title: &str, now_ms: i64) -> Result<()> {
    pool.write(RECORD_RELEASE, params![abs_path, release_title, now_ms])
}

const RELEASE_OF: &str = "SELECT release_title FROM file_releases WHERE abs_path = ?1";

pub fn release_of(pool: &Pool, abs_path: &str) -> Result<Option<String>> {
    pool.query_optional(RELEASE_OF, params![abs_path], |r| r.get(0))
}

const PLACE_BESIDE: &str = "INSERT OR IGNORE INTO beside_grabs (download_id) VALUES (?1)";

/// Marks a download as a copy to place beside what the title holds.
pub fn place_beside(pool: &Pool, download_id: &str) -> Result<()> {
    pool.write(PLACE_BESIDE, params![download_id])
}

const IS_BESIDE: &str = "SELECT EXISTS (SELECT 1 FROM beside_grabs WHERE download_id = ?1)";

pub fn is_beside(pool: &Pool, download_id: &str) -> Result<bool> {
    pool.query_row(IS_BESIDE, params![download_id], |r| r.get(0))
}

const UPGRADE_BASE_DELAY_MS: i64 = 12 * 60 * 60 * 1000;
const UPGRADE_MAX_DELAY_MS: i64 = 7 * 24 * 60 * 60 * 1000;

const LAST_UPGRADE_SEARCH: &str =
    "SELECT last_at, attempts FROM upgrade_searches WHERE kind = ?1 AND tmdb_id = ?2";

/// Whether a title's next upgrade search is due: half a day after a search
/// that grabbed, doubling with each one that found nothing, at most a week.
pub fn upgrade_due(pool: &Pool, kind: RequestKind, tmdb_id: u64, now_ms: i64) -> Result<bool> {
    let last: Option<(i64, i64)> = pool.query_optional(
        LAST_UPGRADE_SEARCH,
        params![kind.as_str(), tmdb_id as i64],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    Ok(last.is_none_or(|(at, attempts)| now_ms >= at + upgrade_delay(attempts)))
}

fn upgrade_delay(attempts: i64) -> i64 {
    let factor = 1i64 << attempts.clamp(0, 4);
    (UPGRADE_BASE_DELAY_MS * factor).min(UPGRADE_MAX_DELAY_MS)
}

const RECORD_UPGRADE_SEARCH: &str = "INSERT INTO upgrade_searches (kind, tmdb_id, last_at, attempts) VALUES (?1, ?2, ?3, ?4) \
    ON CONFLICT(kind, tmdb_id) DO UPDATE SET last_at = excluded.last_at, \
        attempts = CASE WHEN ?4 = 0 THEN 0 ELSE upgrade_searches.attempts + 1 END";

/// Stamps an upgrade search; one that grabbed nothing stretches the next wait.
pub fn record_upgrade_search(
    pool: &Pool,
    title: &kroma::domain::MonitoredTitle,
    now_ms: i64,
    grabbed: bool,
) -> Result<()> {
    pool.write(
        RECORD_UPGRADE_SEARCH,
        params![
            title.kind.as_str(),
            title.tmdb_id as i64,
            now_ms,
            i64::from(!grabbed)
        ],
    )
}
