use std::collections::HashMap;

use rusqlite::params;

use crate::text_pairs::text_pairs;
use crate::{Pool, Result};

const IN_ORDER: &str = "season = 0, season, episode, id";

/// The first regular episode the library holds of every show, by show: a
/// special only when it holds nothing else.
pub fn opening_episodes(pool: &Pool) -> Result<HashMap<String, String>> {
    text_pairs(
        pool,
        &format!(
            "SELECT show_id, id FROM (\
               SELECT show_id, id, ROW_NUMBER() OVER (PARTITION BY show_id ORDER BY {IN_ORDER}) AS place \
               FROM items WHERE show_id IS NOT NULL AND absent_since IS NULL) \
             WHERE place = 1"
        ),
    )
}

/// [`opening_episodes`] for one show.
pub fn opening_episode(pool: &Pool, show_id: &str) -> Result<Option<String>> {
    let sql = format!(
        "SELECT id FROM items WHERE show_id = ?1 AND absent_since IS NULL \
         ORDER BY {IN_ORDER} LIMIT 1"
    );
    pool.query_optional(&sql, params![show_id], |row| row.get(0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::media::test_support::pool;
    use crate::testing::TempPool;

    fn seed(pool: &TempPool) {
        pool.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t'); \
             INSERT INTO shows (id,library,title,added_at) VALUES ('a','lib','A','t'),('b','lib','B','t'),('c','lib','C','t'); \
             INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at,absent_since) VALUES \
               ('a-special','episode','E','mkv','lib','a',0,1,'t',NULL), \
               ('a-later','episode','E','mkv','lib','a',2,1,'t',NULL), \
               ('a-opening','episode','E','mkv','lib','a',1,2,'t',NULL), \
               ('a-absent','episode','E','mkv','lib','a',1,1,'t',1), \
               ('b-special','episode','E','mkv','lib','b',0,3,'t',NULL), \
               ('film','movie','F','mkv','lib',NULL,NULL,NULL,'t',NULL);",
        );
    }

    #[test]
    fn a_show_opens_with_its_first_regular_episode_on_disk_and_a_special_only_for_want_of_one() {
        let pool = pool();
        seed(&pool);

        let openings = opening_episodes(&pool).unwrap();

        assert_eq!(openings.len(), 2);
        assert_eq!(openings["a"], "a-opening");
        assert_eq!(openings["b"], "b-special");
    }

    #[test]
    fn one_show_asked_about_answers_as_the_whole_list_does() {
        let pool = pool();
        seed(&pool);

        let asked = ["a", "b", "c"].map(|show| opening_episode(&pool, show).unwrap());

        assert_eq!(
            asked.map(|id| id.unwrap_or_default()),
            ["a-opening", "b-special", ""]
        );
    }
}
