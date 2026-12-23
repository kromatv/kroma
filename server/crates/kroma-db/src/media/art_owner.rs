//! Which title a cached image belongs to, read back from the rows that name
//! its public path: enrichment of that title is what puts a cleared file back.

use anyhow::Result;
use rusqlite::{OptionalExtension, Row};

use crate::metadata_core::{ITEM, SHOW};
use crate::Pool;

/// The subject whose enrichment caches `url`: `kind` is `metadata_core::ITEM`
/// or `SHOW`. An episode still answers with its show, since the season fetch
/// is where stills come from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArtOwner {
    pub kind: &'static str,
    pub id: String,
}

struct Lookup {
    sql: &'static str,
    owner: fn(&Row<'_>) -> rusqlite::Result<ArtOwner>,
}

const QUOTED_IN_JSON: [Lookup; 4] = [
    Lookup {
        sql: "SELECT id FROM shows WHERE metadata LIKE ?1 ESCAPE '\\' LIMIT 1",
        owner: show,
    },
    Lookup {
        sql: "SELECT id, kind, show_id FROM items WHERE metadata LIKE ?1 ESCAPE '\\' LIMIT 1",
        owner: item_or_its_show,
    },
    Lookup {
        sql: "SELECT subject_kind, subject_id FROM translations \
             WHERE subject_kind IN ('item', 'show') AND data LIKE ?1 ESCAPE '\\' LIMIT 1",
        owner: translated,
    },
    Lookup {
        sql: "SELECT show_id FROM season_meta WHERE casts LIKE ?1 ESCAPE '\\' LIMIT 1",
        owner: show,
    },
];

const LISTED_STILL: &str = "SELECT show_id FROM episode_guide WHERE still_url = ?1 LIMIT 1";

fn show(r: &Row<'_>) -> rusqlite::Result<ArtOwner> {
    Ok(ArtOwner {
        kind: SHOW,
        id: r.get(0)?,
    })
}

fn item_or_its_show(r: &Row<'_>) -> rusqlite::Result<ArtOwner> {
    let kind: String = r.get(1)?;
    let show_id: Option<String> = r.get(2)?;
    Ok(match show_id {
        Some(id) if kind == "episode" => ArtOwner { kind: SHOW, id },
        _ => ArtOwner {
            kind: ITEM,
            id: r.get(0)?,
        },
    })
}

fn translated(r: &Row<'_>) -> rusqlite::Result<ArtOwner> {
    let kind: String = r.get(0)?;
    Ok(ArtOwner {
        kind: if kind == SHOW { SHOW } else { ITEM },
        id: r.get(1)?,
    })
}

fn quoted_in_json(url: &str) -> String {
    let literal = url
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%\"{literal}\"%")
}

pub fn art_owner(pool: &Pool, url: &str) -> Result<Option<ArtOwner>> {
    let conn = pool.get()?;
    let quoted = quoted_in_json(url);
    for Lookup { sql, owner } in QUOTED_IN_JSON {
        let found = conn.query_row(sql, [&quoted], owner).optional()?;
        if found.is_some() {
            return Ok(found);
        }
    }
    Ok(conn.query_row(LISTED_STILL, [url], show).optional()?)
}

#[cfg(test)]
mod tests;
