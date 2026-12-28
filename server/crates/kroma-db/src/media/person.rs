//! There is no person table: cast and crew live in each title's `metadata`
//! JSON, so a lookup reads every credit through SQLite's JSON1 and matches them
//! in Rust. Folding is why it cannot be a `WHERE`: a slug has already lost the
//! accents and punctuation an SQL comparison would need.

use std::collections::HashMap;

use anyhow::Result;
use rusqlite::Connection;

use kroma_domain::people::{self, Credit, CreditedTitle, PersonMatch};
use kroma_domain::slug::{slug_eq, slugify};

use crate::Pool;

macro_rules! credits {
    ($table:literal, $kind:literal, $kept:literal) => {
        concat!(
            "SELECT t.id, json_extract(c.value,'$.name'), json_extract(c.value,'$.tmdbId') \
               FROM ", $table, " t \
               LEFT JOIN title_shown e ON e.subject_kind = '", $kind, "' AND e.subject_id = t.id, \
                    json_each(t.metadata,'$.cast') c \
              WHERE ", $kept, " AND e.actors IS NULL \
             UNION ALL \
             SELECT t.id, json_extract(a.value,'$.name'), \
                    COALESCE((SELECT json_extract(p.value,'$.tmdbId') FROM json_each(t.metadata,'$.cast') p \
                      WHERE lower(json_extract(p.value,'$.name')) = lower(json_extract(a.value,'$.name')) \
                      LIMIT 1), \
                     (SELECT f.tmdb_id FROM people_found f WHERE f.name = json_extract(a.value,'$.name'))) \
               FROM ", $table, " t \
               JOIN title_shown e ON e.subject_kind = '", $kind, "' AND e.subject_id = t.id, \
                    json_each(e.actors) a \
              WHERE ", $kept, " \
             UNION ALL \
             SELECT t.id, json_extract(c.value,'$.name'), json_extract(c.value,'$.tmdbId') \
               FROM ", $table, " t \
               LEFT JOIN title_shown e ON e.subject_kind = '", $kind, "' AND e.subject_id = t.id, \
                    json_each(t.metadata,'$.crew') c \
              WHERE ", $kept, " \
                AND CASE WHEN json_extract(c.value,'$.job') IN ('Director','Creator') \
                         THEN e.directors IS NULL ELSE e.crew IS NULL END \
             UNION ALL \
             SELECT t.id, json_extract(m.value,'$.name'), \
                    COALESCE((SELECT json_extract(p.value,'$.tmdbId') FROM json_each(t.metadata,'$.crew') p \
                      WHERE lower(json_extract(p.value,'$.name')) = lower(json_extract(m.value,'$.name')) \
                      LIMIT 1), \
                     (SELECT f.tmdb_id FROM people_found f WHERE f.name = json_extract(m.value,'$.name'))) \
               FROM ", $table, " t \
               JOIN title_shown e ON e.subject_kind = '", $kind, "' AND e.subject_id = t.id, \
                    json_each(e.crew) m \
              WHERE ", $kept, " \
             UNION ALL \
             SELECT t.id, d.value, \
                    COALESCE((SELECT json_extract(p.value,'$.tmdbId') FROM json_each(t.metadata,'$.crew') p \
                      WHERE json_extract(p.value,'$.job') IN ('Director','Creator') \
                        AND lower(json_extract(p.value,'$.name')) = lower(d.value) LIMIT 1), \
                     (SELECT f.tmdb_id FROM people_found f WHERE f.name = d.value)) \
               FROM ", $table, " t \
               JOIN title_shown e ON e.subject_kind = '", $kind, "' AND e.subject_id = t.id, \
                    json_each(e.directors) d \
              WHERE ", $kept
        )
    };
}

const MOVIE_CREDITS: &str = credits!("items", "item", "t.kind != 'episode'");

const SHOW_CREDITS: &str = credits!("shows", "show", "TRUE");

/// The person `lookup` names, with the movies and shows crediting them.
/// `lookup` is a provider person id, a URL slug, or a display name in any
/// casing; see [`people::resolve_person`] for which one answers. Episodes are
/// excluded: they inherit their show's credits.
pub fn resolve_person(pool: &Pool, lookup: &str) -> Result<Option<PersonMatch>> {
    Ok(Credits::read(pool)?.resolve(lookup))
}

/// Every credit on a movie or a show, read once so that many lookups can be
/// answered from memory.
pub struct Credits {
    titles: Vec<CreditedTitle>,
    rows: Vec<CreditRow>,
}

struct CreditRow {
    title: usize,
    name: Box<str>,
    tmdb_id: Option<u64>,
}

impl Credits {
    /// Every table [`Credits::read`] reads: a write to one can change a credit.
    pub const TABLES: &[&str] = &["items", "shows", "title_shown", "people_found"];

    pub fn read(pool: &Pool) -> Result<Self> {
        let conn = pool.get()?;
        let mut credits = Self {
            titles: Vec::new(),
            rows: Vec::new(),
        };
        credits.add(&conn, MOVIE_CREDITS, CreditedTitle::Movie)?;
        credits.add(&conn, SHOW_CREDITS, CreditedTitle::Show)?;
        Ok(credits)
    }

    /// [`resolve_person`] over these credits.
    pub fn resolve(&self, lookup: &str) -> Option<PersonMatch> {
        let want = slugify(lookup);
        if want.is_empty() {
            return None;
        }
        let id = lookup.parse::<u64>().ok();
        let kept = self
            .rows
            .iter()
            .filter(|row| id.is_some_and(|id| row.tmdb_id == Some(id)) || slug_eq(&row.name, &want))
            .map(|row| Credit {
                name: row.name.to_string(),
                tmdb_id: row.tmdb_id,
                title: self.titles[row.title].clone(),
            });
        people::resolve_person(kept, lookup)
    }

    fn add(
        &mut self,
        conn: &Connection,
        sql: &str,
        title: fn(String) -> CreditedTitle,
    ) -> Result<()> {
        let mut stmt = conn.prepare(sql)?;
        let mut rows = stmt.query([])?;
        let mut at = HashMap::new();
        while let Some(row) = rows.next()? {
            let Ok(name) = row.get_ref(1)?.as_str() else {
                continue;
            };
            let tmdb_id = row.get_ref(2)?.as_i64_or_null()?;
            let title = self.title_index(&mut at, row.get(0)?, title);
            self.rows.push(CreditRow {
                title,
                name: name.into(),
                tmdb_id: tmdb_id.and_then(|id| u64::try_from(id).ok()),
            });
        }
        Ok(())
    }

    fn title_index(
        &mut self,
        at: &mut HashMap<String, usize>,
        id: String,
        title: fn(String) -> CreditedTitle,
    ) -> usize {
        *at.entry(id).or_insert_with_key(|id| {
            self.titles.push(title(id.clone()));
            self.titles.len() - 1
        })
    }
}

#[cfg(test)]
mod tests;
