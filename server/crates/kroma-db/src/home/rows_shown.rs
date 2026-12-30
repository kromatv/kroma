use anyhow::Result;
use rusqlite::{params, Transaction, TransactionBehavior};

use super::shown::KEPT_DAYS;
use crate::Pool;

/// One page a viewer was served on a day.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct PageShown {
    pub user_id: String,
    /// `home`, `movies` or `shows`.
    pub page: String,
    /// Days since the Unix epoch, in UTC.
    pub day: i64,
}

/// One row of a page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RowHead {
    /// The id of its section, such as `genre:35`.
    pub section: String,
    /// The ids at its head, in their order.
    pub titles: Vec<String>,
}

/// One row of a page a viewer was served.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RowShown {
    pub on: PageShown,
    /// Its place on the page, the first being `0`.
    pub slot: usize,
    pub row: RowHead,
}

/// Notes `rows` as those `on` held, in their order, unless that page is noted
/// for that day already, and forgets what its viewer was served 120 days
/// before.
pub fn note_rows_shown(pool: &Pool, on: &PageShown, rows: &[RowHead]) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if is_noted(&tx, on)? {
        return Ok(());
    }
    note(&tx, on, rows)?;
    tx.execute(
        "DELETE FROM rows_shown WHERE user_id = ?1 AND day < ?2",
        params![on.user_id, on.day - KEPT_DAYS],
    )?;
    tx.commit()?;
    Ok(())
}

fn is_noted(tx: &Transaction, on: &PageShown) -> rusqlite::Result<bool> {
    tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM rows_shown WHERE user_id = ?1 AND day = ?2 AND page = ?3)",
        params![on.user_id, on.day, on.page],
        |r| r.get(0),
    )
}

fn note(tx: &Transaction, on: &PageShown, rows: &[RowHead]) -> Result<()> {
    let mut note = tx.prepare_cached(
        "INSERT INTO rows_shown (user_id, day, page, slot, section, titles) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
    )?;
    for (slot, row) in rows.iter().enumerate() {
        let titles = serde_json::to_string(&row.titles)?;
        let (slot, section) = (slot as i64, &row.section);
        note.execute(params![on.user_id, on.day, on.page, slot, section, titles])?;
    }
    Ok(())
}

/// Every row noted, by viewer, day, page and place.
pub fn rows_shown(pool: &Pool) -> Result<Vec<RowShown>> {
    pool.query_map(
        "SELECT user_id, day, page, slot, section, titles FROM rows_shown \
         ORDER BY user_id, day, page, slot",
        [],
        |r| {
            let titles: String = r.get(5)?;
            Ok(RowShown {
                on: PageShown {
                    user_id: r.get(0)?,
                    day: r.get(1)?,
                    page: r.get(2)?,
                },
                slot: r.get::<_, i64>(3)? as usize,
                row: RowHead {
                    section: r.get(4)?,
                    titles: serde_json::from_str(&titles).unwrap_or_default(),
                },
            })
        },
    )
}

#[cfg(test)]
mod tests {
    use kroma_domain::Permission;

    use super::*;
    use crate::testing::temp_pool;

    fn viewer(pool: &Pool, name: &str) -> String {
        let email = format!("{name}@example.com");
        crate::create_user(pool, &email, name, "hash", &[Permission::Playback])
            .unwrap()
            .id
    }

    fn on(user_id: &str, page: &str, day: i64) -> PageShown {
        PageShown {
            user_id: user_id.into(),
            page: page.into(),
            day,
        }
    }

    fn row(section: &str, titles: &[&str]) -> RowHead {
        RowHead {
            section: section.into(),
            titles: titles.iter().map(ToString::to_string).collect(),
        }
    }

    fn told(pool: &Pool) -> Vec<String> {
        let shown = rows_shown(pool).unwrap();
        shown
            .iter()
            .map(|s| {
                let titles = s.row.titles.join("+");
                format!(
                    "{} {} {} {} {titles}",
                    s.on.day, s.on.page, s.slot, s.row.section
                )
            })
            .collect()
    }

    #[test]
    fn the_first_page_of_a_day_is_noted_row_by_row_and_a_later_one_is_not() {
        let pool = temp_pool("rows-first");
        let ann = viewer(&pool, "ann");
        let first = [
            row("for-you", &["dune", "heat"]),
            row("genre:35", &["airplane"]),
        ];

        note_rows_shown(&pool, &on(&ann, "home", 100), &first).unwrap();
        for (page, day) in [("home", 100), ("movies", 100), ("home", 101)] {
            note_rows_shown(&pool, &on(&ann, page, day), &[row("trending", &["heat"])]).unwrap();
        }

        assert_eq!(
            told(&pool),
            [
                "100 home 0 for-you dune+heat",
                "100 home 1 genre:35 airplane",
                "100 movies 0 trending heat",
                "101 home 0 trending heat",
            ]
        );
    }

    #[test]
    fn a_viewer_s_rows_of_120_days_ago_are_forgotten_and_nobody_elses() {
        let pool = temp_pool("rows-forgotten");
        let (ann, bob) = (viewer(&pool, "ann"), viewer(&pool, "bob"));
        for (who, day) in [(&ann, 10), (&ann, 11), (&bob, 10)] {
            note_rows_shown(&pool, &on(who, "home", day), &[row("for-you", &["old"])]).unwrap();
        }

        note_rows_shown(&pool, &on(&ann, "home", 131), &[row("for-you", &["new"])]).unwrap();

        let shown = rows_shown(&pool).unwrap();
        let mut days: Vec<i64> = shown.iter().map(|s| s.on.day).collect();
        days.sort_unstable();
        assert_eq!(days, [10, 11, 131]);
    }
}
