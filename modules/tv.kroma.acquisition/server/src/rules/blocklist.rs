//! Releases a title must not be grabbed again from, because their download
//! failed. The admin sees the list and can clear an entry.

use anyhow::Result;
use kroma::db::Pool;
use kroma::domain::RequestKind;
use kroma::prelude::{Ctx, User};
use kroma::{routes, Host, Routes};
use rusqlite::params;
use serde::Serialize;

use crate::http::{require_any, run, READERS};
use crate::wire::{Acknowledged, Kind};

pub(super) fn routes() -> Routes {
    routes![blocklist, unblock]
}

/// `GET /acquisition/blocklist`: releases no title will be grabbed from again.
#[kroma::get("/acquisition/blocklist")]
async fn blocklist(ctx: Ctx, user: User) -> kroma::Result<Vec<Blocked>> {
    require_any(&user, READERS)?;
    let host = Host::from(ctx);
    run(move || list(host.store())).await
}

/// `DELETE /acquisition/blocklist/:id`: let a release back.
#[kroma::delete("/acquisition/blocklist/{id}")]
async fn unblock(ctx: Ctx, user: User, id: String) -> kroma::Result<Acknowledged> {
    require_any(&user, READERS)?;
    let host = Host::from(ctx);
    let ok = run(move || remove(host.store(), &id)).await?;
    Ok(Acknowledged { ok })
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Blocked {
    pub id: String,
    pub kind: Kind,
    pub tmdb_id: u64,
    pub release_title: String,
    pub info_hash: Option<String>,
    pub indexer_id: Option<String>,
    pub reason: String,
    pub added_at: i64,
}

impl Blocked {
    /// Whether this entry is that release. By info hash when both ends know
    /// one, because a tracker renames what it offers; by name otherwise. Any
    /// indexer: the same release fails the same way wherever it is offered.
    pub fn matches(&self, release_title: &str, info_hash: Option<&str>) -> bool {
        self.same_hash(info_hash) || self.same_name(release_title)
    }

    fn same_hash(&self, info_hash: Option<&str>) -> bool {
        match (self.info_hash.as_deref(), info_hash) {
            (Some(blocked), Some(found)) => blocked.trim().eq_ignore_ascii_case(found.trim()),
            _ => false,
        }
    }

    fn same_name(&self, release_title: &str) -> bool {
        self.release_title
            .trim()
            .eq_ignore_ascii_case(release_title.trim())
    }
}

pub fn add(pool: &Pool, entry: &Blocked) -> Result<()> {
    let conn = pool.get()?;
    conn.execute(
        "INSERT OR IGNORE INTO blocklist \
             (id, kind, tmdb_id, release_title, info_hash, indexer_id, reason, added_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            entry.id,
            entry.kind.0.as_str(),
            entry.tmdb_id as i64,
            entry.release_title,
            entry.info_hash,
            entry.indexer_id,
            entry.reason,
            entry.added_at
        ],
    )?;
    Ok(())
}

fn row(r: &rusqlite::Row) -> rusqlite::Result<Blocked> {
    let kind: String = r.get(1)?;
    Ok(Blocked {
        id: r.get(0)?,
        kind: Kind(RequestKind::parse(&kind).unwrap_or(RequestKind::Movie)),
        tmdb_id: r.get::<_, i64>(2)? as u64,
        release_title: r.get(3)?,
        info_hash: r.get(4)?,
        indexer_id: r.get(5)?,
        reason: r.get(6)?,
        added_at: r.get(7)?,
    })
}

const COLS: &str = "id, kind, tmdb_id, release_title, info_hash, indexer_id, reason, added_at";

pub fn for_title(pool: &Pool, kind: RequestKind, tmdb_id: u64) -> Result<Vec<Blocked>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLS} FROM blocklist WHERE kind = ?1 AND tmdb_id = ?2"
    ))?;
    let rows = stmt.query_map(params![kind.as_str(), tmdb_id as i64], row)?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn list(pool: &Pool) -> Result<Vec<Blocked>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLS} FROM blocklist ORDER BY added_at DESC LIMIT 500"
    ))?;
    let rows = stmt.query_map([], row)?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn remove(pool: &Pool, id: &str) -> Result<bool> {
    let conn = pool.get()?;
    Ok(conn.execute("DELETE FROM blocklist WHERE id = ?1", params![id])? > 0)
}

#[cfg(test)]
mod tests {
    use kroma::host::HostStorage as _;
    use kroma::prelude::StatusCode;
    use serde_json::{Value, json};

    use super::*;
    use crate::http::test_support::moderator;

    fn pool() -> kroma::db::testing::TempPool {
        let pool = kroma::db::testing::temp_pool("acq-blocklist");
        super::super::schema::install(&pool);
        pool
    }

    fn entry(id: &str, tmdb_id: u64) -> Blocked {
        Blocked {
            id: id.into(),
            kind: Kind(RequestKind::Movie),
            tmdb_id,
            release_title: "Movie.2020.1080p.WEB-DL-GRP".into(),
            info_hash: Some("abc".into()),
            indexer_id: Some("idx1".into()),
            reason: "failed".into(),
            added_at: 5,
        }
    }

    #[test]
    fn a_blocked_release_is_listed_for_its_title_only() {
        let p = pool();
        add(&p, &entry("b1", 603)).unwrap();
        add(&p, &entry("b2", 604)).unwrap();

        let blocked = for_title(&p, RequestKind::Movie, 603).unwrap();

        assert_eq!(blocked, [entry("b1", 603)]);
    }

    #[test]
    fn the_same_release_from_another_indexer_is_still_blocked() {
        let blocked = entry("b1", 603);

        assert!(blocked.matches(" movie.2020.1080p.web-dl-grp ", None));
        assert!(!blocked.matches("Movie.2020.2160p.WEB-DL-GRP", None));
    }

    #[test]
    fn a_blocked_torrent_is_blocked_under_whatever_name_a_tracker_gives_it() {
        let blocked = entry("b1", 603);

        assert!(blocked.matches("Totally.Different.Name", Some("ABC")));
        assert!(!blocked.matches("Totally.Different.Name", Some("def")));
    }

    #[test]
    fn an_entry_with_no_hash_blocks_nothing_by_hash() {
        let blocked = Blocked {
            info_hash: None,
            ..entry("b1", 603)
        };

        assert!(!blocked.matches("Totally.Different.Name", None));
        assert!(!blocked.matches("Totally.Different.Name", Some("abc")));
    }

    #[test]
    fn clearing_an_entry_lets_the_release_back() {
        let p = pool();
        add(&p, &entry("b1", 603)).unwrap();

        let removed = remove(&p, "b1").unwrap();

        assert!(removed);
        assert!(list(&p).unwrap().is_empty());
    }

    #[tokio::test]
    async fn an_entry_cleared_over_the_api_leaves_the_list() {
        let app = moderator();
        add(app.host().store(), &entry("b1", 603)).unwrap();

        let cleared = app.delete("/acquisition/blocklist/b1").await;

        assert_eq!(cleared.expect(200).json::<Value>(), json!({ "ok": true }));
        let listed = app.get("/acquisition/blocklist").await;
        assert_eq!(listed.expect(200).json::<Value>(), json!([]));
    }

    #[tokio::test]
    async fn clearing_an_entry_nobody_blocked_removes_nothing() {
        let app = moderator();

        let cleared = app.delete("/acquisition/blocklist/gone").await;

        assert_eq!(cleared.expect(200).json::<Value>(), json!({ "ok": false }));
    }

    #[tokio::test]
    async fn a_viewer_can_neither_read_nor_clear_the_blocklist() {
        let app = moderator().signed_in(User::fixture());

        let listed = app.get("/acquisition/blocklist").await;
        let cleared = app.delete("/acquisition/blocklist/b1").await;

        assert_eq!(listed.status(), StatusCode::FORBIDDEN);
        assert_eq!(cleared.status(), StatusCode::FORBIDDEN);
    }
}
