use anyhow::Result;
use rusqlite::{params, OptionalExtension};

use crate::Pool;

/// The ranking last learnt, as [`keep_learnt_ranking`] was given it.
pub fn learnt_ranking(pool: &Pool) -> Result<Option<String>> {
    let conn = pool.get()?;
    let model = conn
        .query_row("SELECT model FROM learnt_ranking", [], |r| r.get(0))
        .optional()?;
    Ok(model)
}

/// Keeps `model`, learnt at `at` (Unix seconds), in place of the one before.
/// `None` forgets it.
pub fn keep_learnt_ranking(pool: &Pool, model: Option<&str>, at: i64) -> Result<()> {
    match model {
        Some(model) => pool.write(
            "INSERT INTO learnt_ranking (id, model, learnt_at) VALUES (1, ?1, ?2) \
             ON CONFLICT (id) DO UPDATE SET model = excluded.model, learnt_at = excluded.learnt_at",
            params![model, at],
        ),
        None => pool.write("DELETE FROM learnt_ranking", []),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::temp_pool;

    #[test]
    fn the_last_ranking_learnt_is_the_one_kept_until_it_is_forgotten() {
        let pool = temp_pool("learnt-ranking");
        let before = learnt_ranking(&pool).unwrap();

        keep_learnt_ranking(&pool, Some("one"), 10).unwrap();
        keep_learnt_ranking(&pool, Some("two"), 20).unwrap();
        let kept = learnt_ranking(&pool).unwrap();
        keep_learnt_ranking(&pool, None, 30).unwrap();

        assert_eq!((before, kept), (None, Some("two".to_string())));
        assert_eq!(learnt_ranking(&pool).unwrap(), None);
    }
}
