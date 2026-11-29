//! Segment markers of episodes and films: one row per `(item_id, kind)`, bounds in ms.

use super::{params, Connection, Pool, Result};
use kroma_domain::{Marker, MarkerKind};
use rusqlite::OptionalExtension;

fn kind_str(kind: MarkerKind) -> &'static str {
    match kind {
        MarkerKind::Intro => "intro",
        MarkerKind::Credits => "credits",
    }
}

fn kind_from_str(s: &str) -> Option<MarkerKind> {
    match s {
        "intro" => Some(MarkerKind::Intro),
        "credits" => Some(MarkerKind::Credits),
        _ => None,
    }
}

pub fn item_ids_with_markers(pool: &Pool) -> Result<std::collections::HashSet<String>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare("SELECT DISTINCT item_id FROM markers")?;
    let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// An intro-less episode also has none: combine with the ledger.
pub fn has_markers(pool: &Pool, item_id: &str) -> Result<bool> {
    let conn = pool.get()?;
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM markers WHERE item_id=?1",
        params![item_id],
        |r| r.get(0),
    )?;
    Ok(n > 0)
}

/// Where the credits of `item_id` start, when a marker says so.
pub fn credits_start_ms(conn: &Connection, item_id: &str) -> rusqlite::Result<Option<i64>> {
    conn.query_row(
        "SELECT start_ms FROM markers WHERE item_id = ?1 AND kind = 'credits'",
        params![item_id],
        |r| r.get::<_, i64>(0),
    )
    .optional()
}

/// Unknown kinds are skipped, so a future kind cannot break older clients.
pub fn markers_for_item(conn: &Connection, item_id: &str) -> rusqlite::Result<Vec<Marker>> {
    let mut stmt = conn.prepare(
        "SELECT kind, start_ms, end_ms FROM markers WHERE item_id = ?1 ORDER BY start_ms",
    )?;
    let rows = stmt.query_map(params![item_id], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, i64>(2)?,
        ))
    })?;
    let mut out = Vec::new();
    for r in rows {
        let (kind, start, end) = r?;
        if let Some(kind) = kind_from_str(&kind) {
            out.push(Marker {
                kind,
                start_ms: start.max(0) as u64,
                end_ms: end.max(0) as u64,
            });
        }
    }
    Ok(out)
}

/// [`markers_for_item`] over many items; ids absent from the result have none.
pub(crate) fn markers_for_items(
    conn: &Connection,
    item_ids: &[&str],
) -> rusqlite::Result<std::collections::HashMap<String, Vec<Marker>>> {
    let mut out: std::collections::HashMap<String, Vec<Marker>> = std::collections::HashMap::new();
    for chunk in item_ids.chunks(super::IN_CHUNK) {
        let ph = vec!["?"; chunk.len()].join(",");
        let mut stmt = conn.prepare(&format!(
            "SELECT item_id, kind, start_ms, end_ms FROM markers \
             WHERE item_id IN ({ph}) ORDER BY start_ms",
        ))?;
        let rows = stmt.query_map(rusqlite::params_from_iter(chunk.iter()), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?;
        for row in rows {
            let (item_id, kind, start, end) = row?;
            if let Some(kind) = kind_from_str(&kind) {
                out.entry(item_id).or_default().push(Marker {
                    kind,
                    start_ms: start.max(0) as u64,
                    end_ms: end.max(0) as u64,
                });
            }
        }
    }
    Ok(out)
}

/// Overwrites only when `source` ranks at least as high as the stored one
/// (`manual` > `fingerprint` = `video` > `chapters`).
pub fn set_marker(
    pool: &Pool,
    item_id: &str,
    kind: MarkerKind,
    start_ms: u64,
    end_ms: u64,
    source: &str,
) -> Result<()> {
    let conn = pool.get()?;
    conn.execute(
        "INSERT INTO markers (item_id, kind, start_ms, end_ms, source, updated_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, datetime('now')) \
         ON CONFLICT(item_id, kind) DO UPDATE SET \
           start_ms = excluded.start_ms, end_ms = excluded.end_ms, \
           source = excluded.source, updated_at = excluded.updated_at \
         WHERE (CASE excluded.source WHEN 'manual' THEN 3 WHEN 'fingerprint' THEN 2 WHEN 'video' THEN 2 WHEN 'chapters' THEN 1 ELSE 0 END) \
            >= (CASE markers.source WHEN 'manual' THEN 3 WHEN 'fingerprint' THEN 2 WHEN 'video' THEN 2 WHEN 'chapters' THEN 1 ELSE 0 END)",
        params![item_id, kind_str(kind), start_ms as i64, end_ms as i64, source],
    )?;
    Ok(())
}

/// Drops what an earlier detection wrote for `kind` on `item_id`, leaving a
/// manual marker in place, so a new run's verdict replaces the old one.
pub fn clear_detected_marker(pool: &Pool, item_id: &str, kind: MarkerKind) -> Result<()> {
    pool.get()?.execute(
        "DELETE FROM markers WHERE item_id = ?1 AND kind = ?2 AND source <> 'manual'",
        params![item_id, kind_str(kind)],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempPool;

    fn pool_with_item() -> TempPool {
        let pool = crate::testing::temp_pool("mark");
        let conn = pool.get().unwrap();
        conn.execute("INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t')", []).unwrap();
        conn.execute(
            "INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('e1','episode','Ep','mkv','lib','t')",
            [],
        )
        .unwrap();
        drop(conn);
        pool
    }

    #[test]
    fn set_read_and_order_markers() {
        let p = pool_with_item();
        assert!(!has_markers(&p, "e1").unwrap());
        assert!(item_ids_with_markers(&p).unwrap().is_empty());

        set_marker(&p, "e1", MarkerKind::Credits, 60_000, 65_000, "chapters").unwrap();
        set_marker(&p, "e1", MarkerKind::Intro, 0, 5_000, "chapters").unwrap();

        assert!(has_markers(&p, "e1").unwrap());
        assert!(item_ids_with_markers(&p).unwrap().contains("e1"));

        let conn = p.get().unwrap();
        let markers = markers_for_item(&conn, "e1").unwrap();
        assert_eq!(markers.len(), 2);
        assert_eq!(markers[0].kind, MarkerKind::Intro);
        assert_eq!(markers[0].start_ms, 0);
        assert_eq!(markers[0].end_ms, 5_000);
        assert_eq!(markers[1].kind, MarkerKind::Credits);

        let batch = markers_for_items(&conn, &["e1", "ghost"]).unwrap();
        assert_eq!(batch["e1"].len(), 2);
        assert!(!batch.contains_key("ghost"));
    }

    #[test]
    fn provenance_precedence() {
        let p = pool_with_item();
        set_marker(&p, "e1", MarkerKind::Intro, 0, 5_000, "fingerprint").unwrap();
        // Lower-ranked source: must not clobber the fingerprint marker.
        set_marker(&p, "e1", MarkerKind::Intro, 999, 1_000, "chapters").unwrap();
        let conn = p.get().unwrap();
        assert_eq!(markers_for_item(&conn, "e1").unwrap()[0].end_ms, 5_000);
        drop(conn);

        set_marker(&p, "e1", MarkerKind::Intro, 100, 200, "manual").unwrap();
        let conn = p.get().unwrap();
        let m = &markers_for_item(&conn, "e1").unwrap()[0];
        assert_eq!((m.start_ms, m.end_ms), (100, 200));
    }

    #[test]
    fn clearing_a_detected_marker_keeps_the_manual_one_and_the_other_kind() {
        let p = pool_with_item();
        set_marker(&p, "e1", MarkerKind::Intro, 0, 5_000, "fingerprint").unwrap();
        set_marker(&p, "e1", MarkerKind::Credits, 60_000, 65_000, "manual").unwrap();

        clear_detected_marker(&p, "e1", MarkerKind::Intro).unwrap();
        clear_detected_marker(&p, "e1", MarkerKind::Credits).unwrap();

        let conn = p.get().unwrap();
        let left = markers_for_item(&conn, "e1").unwrap();
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].kind, MarkerKind::Credits);
    }

    #[test]
    fn a_film_is_hydrated_with_its_markers_like_an_episode() {
        let p = pool_with_item();
        p.get()
            .unwrap()
            .execute(
                "INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m1','movie','Film','mkv','lib','t')",
                [],
            )
            .unwrap();
        set_marker(&p, "m1", MarkerKind::Credits, 5_000_000, 5_400_000, "chapters").unwrap();

        let one = crate::media::get_item(&p, "m1").unwrap().unwrap();
        let conn = p.get().unwrap();
        let many = crate::hydrate::items_by_ids_ordered(&conn, &["m1"]).unwrap();

        assert_eq!(one.markers.len(), 1);
        assert_eq!(one.markers[0].start_ms, 5_000_000);
        assert_eq!(many[0].markers.len(), 1);
        assert_eq!(many[0].markers[0].kind, MarkerKind::Credits);
    }

    #[test]
    fn a_marker_kind_this_build_does_not_know_is_skipped_rather_than_fatal() {
        let p = pool_with_item();
        let conn = p.get().unwrap();
        conn.execute_batch(
            "INSERT INTO markers (item_id,kind,start_ms,end_ms,source,updated_at) VALUES ('e1','intro',0,30000,'chapters','t');\
             INSERT INTO markers (item_id,kind,start_ms,end_ms,source,updated_at) VALUES ('e1','recap',30000,45000,'chapters','t');\
             INSERT INTO markers (item_id,kind,start_ms,end_ms,source,updated_at) VALUES ('e1','credits',3500000,3600000,'chapters','t');",
        )
        .unwrap();

        let markers = markers_for_item(&conn, "e1").unwrap();
        assert_eq!(
            markers.len(),
            2,
            "the future 'recap' kind is dropped, not surfaced"
        );
        assert_eq!(markers[0].kind, MarkerKind::Intro);
        assert_eq!(markers[1].kind, MarkerKind::Credits);
        assert_eq!(markers_for_items(&conn, &["e1"]).unwrap()["e1"].len(), 2);
    }
}
