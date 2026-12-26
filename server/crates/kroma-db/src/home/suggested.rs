use anyhow::Result;
use rusqlite::params;

use crate::Pool;

const KEPT: i64 = 365 * 86_400;

/// A title a notification suggested to a viewer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Suggested {
    pub user_id: String,
    /// The movie or the show.
    pub title_id: String,
    /// Unix seconds.
    pub at: i64,
}

/// Notes one suggestion, and forgets those its viewer had a year before it.
pub fn note_suggested(pool: &Pool, told: &Suggested) -> Result<()> {
    pool.execute(
        "INSERT OR REPLACE INTO titles_suggested (user_id, title_id, at) VALUES (?1, ?2, ?3)",
        params![told.user_id, told.title_id, told.at],
    )?;
    pool.execute(
        "DELETE FROM titles_suggested WHERE user_id = ?1 AND at < ?2",
        params![told.user_id, told.at - KEPT],
    )?;
    Ok(())
}

/// Every suggestion of the last year, the earliest first.
pub fn titles_suggested(pool: &Pool) -> Result<Vec<Suggested>> {
    let told: Vec<(String, String, i64)> = pool.query_map(
        "SELECT user_id, title_id, at FROM titles_suggested ORDER BY at, user_id, title_id",
        [],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;
    let each = |(user_id, title_id, at)| Suggested {
        user_id,
        title_id,
        at,
    };
    Ok(told.into_iter().map(each).collect())
}

/// When each viewer started what they stopped playing at `since` (Unix seconds)
/// or later, as `(user, started_at)`, the earliest first.
pub fn starts_since(pool: &Pool, since: i64) -> Result<Vec<(String, i64)>> {
    pool.query_map(
        "SELECT user_id, started_at FROM play_history \
         WHERE user_id IS NOT NULL AND ended_at >= ?1 ORDER BY started_at",
        params![since],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::home::test_support::{seeded, seeded_user};

    fn told(user: &str, title: &str, at: i64) -> Suggested {
        Suggested {
            user_id: user.into(),
            title_id: title.into(),
            at,
        }
    }

    #[test]
    fn suggestions_come_back_the_earliest_first_and_are_forgotten_after_a_year() {
        let pool = seeded();
        let (ann, bob) = (seeded_user(&pool), another(&pool));
        for suggestion in [
            told(&ann, "old", 0),
            told(&bob, "old", 0),
            told(&ann, "heat", KEPT),
            told(&ann, "dune", KEPT + 1),
        ] {
            note_suggested(&pool, &suggestion).unwrap();
        }

        assert_eq!(
            titles_suggested(&pool).unwrap(),
            [
                told(&bob, "old", 0),
                told(&ann, "heat", KEPT),
                told(&ann, "dune", KEPT + 1)
            ]
        );
    }

    #[test]
    fn a_title_suggested_again_is_noted_at_its_latest_time() {
        let pool = seeded();
        let ann = seeded_user(&pool);

        note_suggested(&pool, &told(&ann, "heat", 10)).unwrap();
        note_suggested(&pool, &told(&ann, "heat", 20)).unwrap();

        assert_eq!(titles_suggested(&pool).unwrap(), [told(&ann, "heat", 20)]);
    }

    #[test]
    fn starts_are_read_from_a_moment_on_and_never_without_a_viewer() {
        let pool = seeded();
        let ann = seeded_user(&pool);
        for (id, user, at) in [
            ("p1", Some(&ann), 80),
            ("p2", Some(&ann), 200),
            ("p3", Some(&ann), 90),
            ("p4", None, 150),
        ] {
            pool.execute(
                "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
                 VALUES (?1,?2,'c1','movie','T',?3,?3 + 10)",
                params![id, user, at],
            )
            .unwrap();
        }

        let starts = starts_since(&pool, 100).unwrap();

        assert_eq!(starts, [(ann.clone(), 90), (ann, 200)]);
    }

    fn another(pool: &Pool) -> String {
        crate::create_user(pool, "bob@example.com", "Bob", "hash", &[])
            .unwrap()
            .id
    }
}
