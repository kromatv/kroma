//! What the library holds: per-library counts, bytes on disk, enrichment cover.

use anyhow::Result;

use crate::{Pool, Statements};

/// Per-library item count + total bytes on disk.
pub fn library_stats(pool: &Pool) -> Result<Vec<kroma_domain::LibraryStat>> {
    pool.query_map(
        "SELECT i.library, COUNT(DISTINCT i.id) AS items, COALESCE(SUM(f.size),0) AS bytes \
         FROM items i LEFT JOIN files f ON f.item_id = i.id \
         GROUP BY i.library",
        [],
        |r| {
            Ok(kroma_domain::LibraryStat {
                id: r.get(0)?,
                item_count: r.get(1)?,
                total_bytes: r.get(2)?,
            })
        },
    )
}

/// Every table [`total_media_bytes`] reads.
pub const MEDIA_BYTES_FROM: &[&str] = &["files"];

/// Total bytes across all indexed files (the "Utilisé" storage stat).
pub fn total_media_bytes(pool: &Pool) -> Result<i64> {
    pool.value("SELECT COALESCE(SUM(size),0) FROM files", [])
}

/// Every table [`metadata_counts`] reads.
pub const DESCRIBED_FROM: &[&str] = &["items", "shows", "item_vectors"];

/// Counts for the cache panel: `(enriched items, enriched shows, embeddings)`
/// how many movies/videos and shows carry resolved TMDB metadata, and how many
/// title embeddings are stored.
pub fn metadata_counts(pool: &Pool) -> Result<(i64, i64, i64)> {
    let conn = pool.get()?;
    // Episodes also carry metadata but aren't "titles"; exclude them so the
    // count matches the movie/loose-video figure the panel documents.
    let items: i64 = conn.value(
        "SELECT COUNT(*) FROM items WHERE metadata IS NOT NULL AND kind != 'episode'",
        [],
    )?;
    let shows: i64 = conn.value("SELECT COUNT(*) FROM shows WHERE metadata IS NOT NULL", [])?;
    let vectors: i64 = conn.value("SELECT COUNT(*) FROM item_vectors", [])?;
    Ok((items, shows, vectors))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::admin::test_support::*;

    #[test]
    fn library_and_metadata_stats() {
        let p = pool();
        p.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
             INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
             VALUES ('m1','movie','Dune','mkv','lib','t','{\"tmdbId\":1}');
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m2','movie','U','mkv','lib','t');
             INSERT INTO files (id,item_id,abs_path,size) VALUES ('f1','m1','/a',1500);
             INSERT INTO files (id,item_id,abs_path,size) VALUES ('f2','m1','/b',500);
             INSERT INTO shows (id,library,title,added_at,metadata) VALUES ('s1','lib','S','t','{\"tmdbId\":2}');
             INSERT INTO item_vectors (id,dim,vec,updated_at) VALUES ('m1',2,x'0000','t')",
        );
        let stats = library_stats(&p).unwrap();
        assert_eq!(stats.len(), 1);
        assert_eq!(stats[0].id, "lib");
        assert_eq!(stats[0].item_count, 2);
        assert_eq!(stats[0].total_bytes, 2000);
        assert_eq!(total_media_bytes(&p).unwrap(), 2000);
        assert_eq!(metadata_counts(&p).unwrap(), (1, 1, 1));
    }

    #[test]
    fn the_cache_panel_counts_error_rather_than_reporting_an_empty_catalogue() {
        let p = pool();
        p.sql("DROP TABLE items");

        assert!(metadata_counts(&p).is_err());
    }
}
