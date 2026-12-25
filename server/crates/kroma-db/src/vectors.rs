//! Content-embedding storage + brute-force vector search.
//!
//! One row per title (movie OR show) in `item_vectors`, stored L2-normalized so
//! cosine similarity is a plain dot product. Past ~50k items, swap
//! [`load_vectors`] for an ANN index.

use std::collections::HashSet;

use super::{now_or_blank, params, Pool, Result};

mod phrases;
mod recommendations;

#[cfg(test)]
mod test_support;

pub use phrases::*;
pub use recommendations::*;

/// Insert/replace one title's embedding. `vec` MUST already be L2-normalized.
/// An empty `vec` is what an embedder that did not answer returns: it stores
/// nothing and leaves any vector already there.
pub fn set_item_vector(pool: &Pool, id: &str, vec: &[f32]) -> Result<()> {
    if vec.is_empty() {
        return Ok(());
    }
    pool.write(
        "INSERT INTO item_vectors (id, dim, vec, updated_at) VALUES (?1, ?2, ?3, ?4) \
         ON CONFLICT(id) DO UPDATE SET dim=excluded.dim, vec=excluded.vec, updated_at=excluded.updated_at",
        params![id, vec.len() as i64, vec_to_blob(vec), now_or_blank()],
    )
}

/// Ids that have a stored embedding.
pub fn item_ids_with_vector(pool: &Pool) -> Result<HashSet<String>> {
    pool.query_map("SELECT id FROM item_vectors", [], |r| r.get(0))
}

const VECTOR_COUNT: &str = "SELECT COUNT(*) FROM item_vectors WHERE id=?1";

/// Whether a title has a stored embedding.
pub fn has_vector(pool: &Pool, id: &str) -> Result<bool> {
    pool.query_row(VECTOR_COUNT, params![id], |r| r.get(0))
}

/// Delete one title's stored embedding, so a reprocess recomputes it.
pub fn clear_item_vector(pool: &Pool, id: &str) -> Result<()> {
    pool.write("DELETE FROM item_vectors WHERE id=?1", params![id])
}

/// The stored embedding dimension for one id, or `None` if unset. Cheaper than
/// [`vector_dims`] when checking a single id.
pub fn vector_dim(pool: &Pool, id: &str) -> Result<Option<usize>> {
    let dim: Option<i64> = pool.query_optional(
        "SELECT dim FROM item_vectors WHERE id=?1",
        params![id],
        |r| r.get(0),
    )?;
    Ok(dim.map(|d| d as usize))
}

/// Current stored embedding dimension per id, so a re-embed can skip vectors
/// already at the active embedder's dim.
pub fn vector_dims(pool: &Pool) -> Result<std::collections::HashMap<String, usize>> {
    pool.query_map("SELECT id, dim FROM item_vectors", [], |r| {
        Ok((r.get(0)?, r.get::<_, i64>(1)? as usize))
    })
}

/// Drop vectors whose id is no longer a live item or show (call after a rescan;
/// `item_vectors` has no FK because it spans both tables).
pub fn prune_orphan_vectors(pool: &Pool) -> Result<usize> {
    pool.execute(
        "DELETE FROM item_vectors WHERE id NOT IN (SELECT id FROM items) \
                                     AND id NOT IN (SELECT id FROM shows)",
        [],
    )
}

/// Load every stored vector as `(id, vector)`. The working set for all searches.
pub fn load_vectors(pool: &Pool) -> Result<Vec<(String, Vec<f32>)>> {
    pool.query_map("SELECT id, vec FROM item_vectors", [], |r| {
        Ok((
            r.get::<_, String>(0)?,
            blob_to_vec(&r.get::<_, Vec<u8>>(1)?),
        ))
    })
}

const RECENTLY_WATCHED: &str = "SELECT item_id FROM play_history \
    WHERE user_id = ?1 AND item_id IS NOT NULL \
    GROUP BY item_id ORDER BY MAX(ended_at) DESC LIMIT 50";

/// Most-recently-watched distinct item ids for one user (newest first, capped):
/// the taste window for "For You" and the section generator.
pub fn recent_watched_ids(pool: &Pool, user_id: &str) -> Result<Vec<String>> {
    pool.query_map(RECENTLY_WATCHED, params![user_id], |r| r.get(0))
}

fn vec_to_blob(v: &[f32]) -> Vec<u8> {
    v.iter().flat_map(|x| x.to_le_bytes()).collect()
}

fn blob_to_vec(bytes: &[u8]) -> Vec<f32> {
    bytes
        .as_chunks::<4>()
        .0
        .iter()
        .map(|c| f32::from_le_bytes(*c))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vectors::test_support::*;

    #[test]
    fn store_query_and_dims() {
        let p = seeded();
        assert!(has_vector(&p, "a").unwrap());
        assert!(!has_vector(&p, "ghost").unwrap());
        assert_eq!(item_ids_with_vector(&p).unwrap().len(), 3);
        assert_eq!(vector_dim(&p, "a").unwrap(), Some(2));
        assert!(vector_dim(&p, "ghost").unwrap().is_none());
        assert_eq!(vector_dims(&p).unwrap().len(), 3);

        // Blob roundtrip is bit-exact.
        let loaded: std::collections::HashMap<String, Vec<f32>> =
            load_vectors(&p).unwrap().into_iter().collect();
        assert_eq!(loaded["b"], vec![0.8, 0.6]);

        // Upsert overwrites in place (dim can change).
        set_item_vector(&p, "a", &[0.0, 0.0, 1.0]).unwrap();
        assert_eq!(vector_dim(&p, "a").unwrap(), Some(3));

        clear_item_vector(&p, "a").unwrap();
        assert!(!has_vector(&p, "a").unwrap());
    }

    #[test]
    fn what_an_account_watched_last_comes_first_and_once() {
        let p = seeded();
        p.sql(
            "INSERT INTO play_history (id,user_id,item_id,title,kind,started_at,ended_at) VALUES \
             ('p1','u1','a','T','movie',0,1), ('p2','u1','b','T','movie',0,2), \
             ('p3','u1','a','T','movie',0,3)",
        );

        assert_eq!(recent_watched_ids(&p, "u1").unwrap(), ["a", "b"]);
        assert!(recent_watched_ids(&p, "u2").unwrap().is_empty());
    }

    #[test]
    fn prune_orphans_drops_vectors_without_a_title() {
        let p = seeded();
        // Add a vector for an id that is neither an item nor a show.
        set_item_vector(&p, "orphan", &[1.0, 1.0]).unwrap();
        assert_eq!(prune_orphan_vectors(&p).unwrap(), 1);
        assert!(!has_vector(&p, "orphan").unwrap());
        assert!(has_vector(&p, "a").unwrap());
    }

    #[test]
    fn an_empty_vector_keeps_the_one_already_stored() {
        let p = seeded();

        set_item_vector(&p, "a", &[]).unwrap();

        assert_eq!(vector_dim(&p, "a").unwrap(), Some(2));
    }

    #[test]
    fn an_empty_vector_stores_no_row() {
        let p = seeded();

        set_item_vector(&p, "orphan", &[]).unwrap();

        assert!(!has_vector(&p, "orphan").unwrap());
    }
}
