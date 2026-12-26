use anyhow::Result;

use crate::Pool;

/// A movie or a show somebody asked for, and when.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Asked {
    pub user_id: String,
    pub show: bool,
    pub tmdb_id: u64,
    /// Unix seconds.
    pub at: i64,
}

/// Everything anybody asked for, whatever became of it, oldest first.
pub fn asked(pool: &Pool) -> Result<Vec<Asked>> {
    pool.query_map(
        "SELECT requested_by, kind = 'show', tmdb_id, created_at / 1000 FROM requests \
          WHERE requested_by IS NOT NULL ORDER BY created_at, id",
        [],
        |r| {
            Ok(Asked {
                user_id: r.get(0)?,
                show: r.get(1)?,
                tmdb_id: r.get::<_, i64>(2)? as u64,
                at: r.get(3)?,
            })
        },
    )
}

#[cfg(test)]
mod tests {
    use kroma_domain::RequestKind;

    use super::super::tests::{new_req, pool};
    use super::*;
    use crate::requests::{insert_request, NewRequest};

    #[test]
    fn each_title_comes_back_with_who_asked_for_it_and_when_and_never_one_nobody_did() {
        let pool = pool();
        let ann = crate::create_user(&pool, "ann@e.com", "ann", "hash", &[])
            .unwrap()
            .id;
        let by_ann = |req: NewRequest| NewRequest {
            requested_by: Some(ann.clone()),
            ..req
        };
        let show = by_ann(new_req("r1", RequestKind::Show, 7, None));
        let film = by_ann(new_req("r2", RequestKind::Movie, 8, None));
        insert_request(&pool, &show, 20_000).unwrap();
        insert_request(&pool, &film, 10_999).unwrap();
        insert_request(&pool, &new_req("r3", RequestKind::Movie, 9, None), 5_000).unwrap();

        let asked = asked(&pool).unwrap();

        let read: Vec<(bool, u64, i64)> = asked.iter().map(|a| (a.show, a.tmdb_id, a.at)).collect();
        assert_eq!(read, [(false, 8, 10), (true, 7, 20)]);
        assert!(asked.iter().all(|a| a.user_id == ann));
    }
}
