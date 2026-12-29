//! One table for every localized string, keyed `(subject_kind, subject_id, lang)`
//! with `subject_kind` in `'item'|'show'|'episode'|'episode_guide'|'season_cast'|'curated'|'suggestion'`.
//! Reads fall back requested langs -> `en`, and read only those, so a catalog
//! page costs the same whether the server stores two languages or ten.

use std::collections::HashMap;

pub(crate) const FALLBACK: &str = "en";

/// What a row is expected to carry. Bumped when the payload grows a field that
/// existing rows cannot have, so a catalog written before the change is refilled
/// instead of being mistaken for complete.
pub const REV: u32 = 2;

use serde::{Deserialize, Serialize};

use super::{params, Connection, Pool, Result};

/// Values for the `source` column.
pub const TMDB: &str = "tmdb";
pub const LLM: &str = "llm";

/// The payload stored per `(subject, lang)`; every field is skip-if-empty so a row
/// only carries what its `subject_kind` needs.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TransData {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tagline: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub overview: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub genres: Vec<String>,
    // Aligned by index to the subject's core `cast` (or the season cast for `season_cast`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub characters: Vec<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    // The poster and the logo carry the title as printed artwork; the backdrop
    // has no text on it and is kept once per title on the core row.
    #[serde(rename = "posterUrl", default, skip_serializing_if = "Option::is_none")]
    pub poster_url: Option<String>,
    #[serde(rename = "logoUrl", default, skip_serializing_if = "Option::is_none")]
    pub logo_url: Option<String>,
    /// The [`REV`] this row was written at; absent on everything written before
    /// revisions existed, which reads as 0 and so as stale.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub rev: u32,
}

fn is_zero(v: &u32) -> bool {
    *v == 0
}

impl TransData {
    /// Whether the row says anything a reader would see. A row carrying only a
    /// revision is a marker that the language was asked for and had nothing:
    /// enough to stop asking, never enough to serve.
    fn has_text(&self) -> bool {
        !(self.title.is_none()
            && self.tagline.is_none()
            && self.overview.is_none()
            && self.genres.is_empty()
            && self.characters.is_empty()
            && self.reason.is_none()
            && self.poster_url.is_none()
            && self.logo_url.is_none())
    }

    fn or_text_of(self, fallback: TransData) -> TransData {
        TransData {
            title: self.title.or(fallback.title),
            tagline: self.tagline.or(fallback.tagline),
            overview: self.overview.or(fallback.overview),
            genres: non_empty_or(self.genres, fallback.genres),
            characters: each_or(self.characters, fallback.characters),
            reason: self.reason.or(fallback.reason),
            ..self
        }
    }
}

/// Upsert one `(subject, lang)` translation.
pub fn put(
    pool: &Pool,
    kind: &str,
    id: &str,
    lang: &str,
    source: &str,
    data: &TransData,
) -> Result<()> {
    let conn = pool.get()?;
    write(&conn, kind, id, lang, source, data)
}

/// Connection-level upsert, so a caller writing every language for one title
/// shares a single connection.
pub(crate) fn write(
    conn: &Connection,
    kind: &str,
    id: &str,
    lang: &str,
    source: &str,
    data: &TransData,
) -> Result<()> {
    let json = serde_json::to_string(data).unwrap_or_else(|_| "{}".into());
    conn.execute(
        "INSERT INTO translations (subject_kind,subject_id,lang,source,data,updated_at) \
         VALUES (?1,?2,?3,?4,?5,?6) \
         ON CONFLICT(subject_kind,subject_id,lang) DO UPDATE SET \
             source=excluded.source, data=excluded.data, updated_at=excluded.updated_at",
        params![kind, id, lang, source, json, kroma_primitives::now_ms()],
    )?;
    Ok(())
}

/// `None` only when the subject has no translations at all.
pub fn resolve_one(pool: &Pool, kind: &str, id: &str, lang: &str) -> Result<Option<TransData>> {
    let conn = pool.get()?;
    Ok(resolve_many(&conn, kind, &[id], lang)?.remove(id))
}

/// Ids with no translation at all are absent from the returned map.
pub fn resolve_many(
    conn: &Connection,
    kind: &str,
    ids: &[&str],
    lang: &str,
) -> Result<HashMap<String, TransData>> {
    resolve_in(conn, Subjects { kind, ids }, &[lang])
}

/// Which subjects a read asks the text of: the `ids` of one `kind`.
#[derive(Clone, Copy)]
pub struct Subjects<'a> {
    pub kind: &'a str,
    pub ids: &'a [&'a str],
}

/// [`resolve_many`] for a reader of several languages: each text is read in the
/// first of `langs` that has it, then in English.
pub fn resolve_in(
    conn: &Connection,
    subjects: Subjects<'_>,
    langs: &[&str],
) -> Result<HashMap<String, TransData>> {
    let langs = then_english(langs);
    let raw = load_langs(conn, subjects.kind, subjects.ids, &langs)?;
    Ok(raw
        .into_iter()
        .filter_map(|(id, by_lang)| pick(by_lang, &langs).map(|d| (id, d)))
        .collect())
}

/// Every stored translation for a subject kind, grouped by id (all languages).
pub fn all_for_kind(pool: &Pool, kind: &str) -> Result<HashMap<String, Vec<TransData>>> {
    let conn = pool.get()?;
    let mut stmt =
        conn.prepare("SELECT subject_id, data FROM translations WHERE subject_kind = ?1")?;
    let rows = stmt.query_map(params![kind], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })?;
    let mut out: HashMap<String, Vec<TransData>> = HashMap::new();
    for row in rows {
        let (id, json) = row?;
        if let Ok(data) = serde_json::from_str::<TransData>(&json) {
            out.entry(id).or_default().push(data);
        }
    }
    Ok(out)
}

/// Which of `langs` this subject cannot serve from a current row: absent
/// entirely, or written before [`REV`] and so missing whatever that revision
/// added.
pub fn stale_langs(pool: &Pool, kind: &str, id: &str, langs: &[&str]) -> Result<Vec<String>> {
    let stored: HashMap<String, String> = pool.query_map(
        "SELECT lang, data FROM translations \
         WHERE subject_kind=?1 AND subject_id=?2 AND source=?3",
        params![kind, id, TMDB],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let is_current = |lang: &str| {
        let data = stored
            .get(lang)
            .map(|json| serde_json::from_str::<TransData>(json));
        matches!(data, Some(Ok(data)) if data.rev >= REV)
    };
    Ok(langs
        .iter()
        .filter(|lang| !is_current(lang))
        .map(|lang| (*lang).to_string())
        .collect())
}

/// `id -> (lang -> data)` with no fallback applied; the caller picks per locale.
pub fn load_all(
    pool: &Pool,
    kind: &str,
    ids: &[&str],
) -> Result<HashMap<String, HashMap<String, TransData>>> {
    let conn = pool.get()?;
    load(&conn, kind, ids)
}

/// Delete every language row for one subject.
pub fn delete_all(conn: &Connection, kind: &str, id: &str) -> Result<()> {
    conn.execute(
        "DELETE FROM translations WHERE subject_kind=?1 AND subject_id=?2",
        params![kind, id],
    )?;
    Ok(())
}

/// Text is merged field by field, the first language first. Art never is: an
/// absent field means the core's art is the right one, so borrowing the fallback
/// language's would hand a French reader an English poster on every title whose
/// French art is the core's.
fn pick(mut by_lang: HashMap<String, TransData>, langs: &[&str]) -> Option<TransData> {
    langs
        .iter()
        .filter_map(|lang| by_lang.remove(*lang))
        .filter(TransData::has_text)
        .reduce(TransData::or_text_of)
}

fn then_english<'a>(langs: &[&'a str]) -> Vec<&'a str> {
    langs.iter().copied().chain([FALLBACK]).collect()
}

fn non_empty_or<T>(asked: Vec<T>, fallback: Vec<T>) -> Vec<T> {
    if asked.is_empty() { fallback } else { asked }
}

fn each_or(asked: Vec<Option<String>>, fallback: Vec<Option<String>>) -> Vec<Option<String>> {
    let len = asked.len().max(fallback.len());
    let mut asked = asked.into_iter();
    let mut fallback = fallback.into_iter();
    (0..len)
        .map(|_| asked.next().flatten().or(fallback.next().flatten()))
        .collect()
}

fn load(
    conn: &Connection,
    kind: &str,
    ids: &[&str],
) -> Result<HashMap<String, HashMap<String, TransData>>> {
    load_langs(conn, kind, ids, &[])
}

fn load_langs(
    conn: &Connection,
    kind: &str,
    ids: &[&str],
    langs: &[&str],
) -> Result<HashMap<String, HashMap<String, TransData>>> {
    let mut out: HashMap<String, HashMap<String, TransData>> = HashMap::new();
    let filter = match langs.len() {
        0 => String::new(),
        n => format!(" AND lang IN ({})", crate::placeholders(n)),
    };
    let rows = super::query_by_subject_ids(
        conn,
        kind,
        ids,
        langs,
        |ph| {
            format!(
                "SELECT subject_id,lang,data FROM translations \
                 WHERE subject_kind=? AND subject_id IN ({ph}){filter}"
            )
        },
        |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        },
    )?;
    for (id, lang, json) in rows {
        let data = serde_json::from_str::<TransData>(&json).unwrap_or_default();
        out.entry(id).or_default().insert(lang, data);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempPool;

    fn pool() -> TempPool {
        crate::testing::temp_pool("trans")
    }

    fn td(title: &str) -> TransData {
        TransData {
            title: Some(title.into()),
            ..Default::default()
        }
    }

    fn film() -> Subjects<'static> {
        Subjects {
            kind: "item",
            ids: &["m1"],
        }
    }

    #[test]
    fn a_row_has_text_once_it_says_anything_a_reader_would_see() {
        assert!(!TransData::default().has_text());
        assert_eq!(serde_json::to_string(&TransData::default()).unwrap(), "{}");
        assert!(td("x").has_text());
        assert!(TransData {
            genres: vec!["Drama".into()],
            ..Default::default()
        }
        .has_text());
        assert!(TransData {
            reason: Some("because".into()),
            ..Default::default()
        }
        .has_text());
    }

    #[test]
    fn a_stored_translation_nobody_can_read_is_left_out() {
        let p = pool();
        put(&p, "show", "s1", "en", TMDB, &td("Severance")).unwrap();
        put(&p, "show", "s1", "fr", TMDB, &td("Dissociation")).unwrap();
        p.sql("UPDATE translations SET data = '7' WHERE lang = 'fr'");

        let all = all_for_kind(&p, "show").unwrap();

        let titles: Vec<_> = all["s1"].iter().map(|kept| kept.title.as_deref()).collect();
        assert_eq!(titles, [Some("Severance")]);
    }

    #[test]
    fn resolve_one_fallback_chain() {
        let p = pool();
        put(
            &p,
            "show",
            "s1",
            "en",
            TMDB,
            &TransData {
                title: Some("Severance".into()),
                overview: Some("work you".into()),
                ..Default::default()
            },
        )
        .unwrap();
        put(&p, "show", "s1", "fr", TMDB, &td("Severance VF")).unwrap();

        assert_eq!(
            resolve_one(&p, "show", "s1", "fr")
                .unwrap()
                .unwrap()
                .title
                .as_deref(),
            Some("Severance VF")
        );
        assert_eq!(
            resolve_one(&p, "show", "s1", "de")
                .unwrap()
                .unwrap()
                .title
                .as_deref(),
            Some("Severance")
        );

        put(&p, "show", "s2", "ja", TMDB, &td("only ja")).unwrap();
        assert!(resolve_one(&p, "show", "s2", "de").unwrap().is_none());

        assert!(resolve_one(&p, "show", "missing", "fr").unwrap().is_none());
    }

    #[test]
    fn a_field_the_reader_language_lacks_is_read_in_english() {
        let p = pool();
        put(
            &p,
            "item",
            "m1",
            "en",
            TMDB,
            &TransData {
                title: Some("Your Name.".into()),
                tagline: Some("A miracle".into()),
                overview: Some("Two strangers".into()),
                genres: vec!["Animation".into()],
                characters: vec![Some("Taki".into()), Some("Mitsuha".into())],
                ..Default::default()
            },
        )
        .unwrap();
        put(
            &p,
            "item",
            "m1",
            "fr",
            TMDB,
            &TransData {
                title: Some("Your Name".into()),
                characters: vec![None, Some("Mitsuha Miyamizu".into())],
                ..Default::default()
            },
        )
        .unwrap();

        let fr = resolve_one(&p, "item", "m1", "fr").unwrap().unwrap();

        assert_eq!(fr.title.as_deref(), Some("Your Name"));
        assert_eq!(fr.tagline.as_deref(), Some("A miracle"));
        assert_eq!(fr.overview.as_deref(), Some("Two strangers"));
        assert_eq!(fr.genres, ["Animation"]);
        assert_eq!(
            fr.characters,
            [Some("Taki".into()), Some("Mitsuha Miyamizu".into())]
        );
    }

    #[test]
    fn a_reader_of_two_languages_reads_each_text_in_the_first_that_has_it() {
        let p = pool();
        let conn = p.get().unwrap();
        let japanese = TransData {
            poster_url: Some("/ja.webp".into()),
            ..td("千と千尋の神隠し")
        };
        let french = TransData {
            overview: Some("Chihiro et les bains".into()),
            ..td("Le Voyage de Chihiro")
        };
        let english = TransData {
            overview: Some("A girl and a bathhouse".into()),
            tagline: Some("The tunnel led Chihiro away".into()),
            ..td("Spirited Away")
        };
        for (lang, text) in [("ja", &japanese), ("fr", &french), ("en", &english)] {
            put(&p, "item", "m1", lang, TMDB, text).unwrap();
        }

        let mut read = resolve_in(&conn, film(), &["ja", "fr"]).unwrap();
        let read = read.remove("m1").unwrap();

        assert_eq!(read.title, japanese.title);
        assert_eq!(read.poster_url, japanese.poster_url);
        assert_eq!(read.overview, french.overview);
        assert_eq!(read.tagline, english.tagline);
    }

    #[test]
    fn a_title_whose_first_language_says_nothing_is_read_whole_in_the_second() {
        let p = pool();
        let conn = p.get().unwrap();
        let french = TransData {
            poster_url: Some("/fr.webp".into()),
            ..td("Le Voyage de Chihiro")
        };
        put(&p, "item", "m1", "ja", TMDB, &TransData::default()).unwrap();
        put(&p, "item", "m1", "fr", TMDB, &french).unwrap();

        let read = resolve_in(&conn, film(), &["ja", "fr"]).unwrap();

        assert_eq!(read["m1"].title, french.title);
        assert_eq!(read["m1"].poster_url, french.poster_url);
    }

    #[test]
    fn upsert_replaces_and_languages_listed() {
        let p = pool();
        put(&p, "item", "m1", "fr", TMDB, &td("old")).unwrap();
        put(&p, "item", "m1", "fr", LLM, &td("new")).unwrap();
        assert_eq!(
            resolve_one(&p, "item", "m1", "fr")
                .unwrap()
                .unwrap()
                .title
                .as_deref(),
            Some("new")
        );

        put(&p, "item", "m1", "en", TMDB, &td("en title")).unwrap();
        let stored = load_all(&p, "item", &["m1"]).unwrap();
        assert_eq!(stored["m1"].len(), 2);
        assert!(stored["m1"].contains_key("en") && stored["m1"].contains_key("fr"));
    }

    #[test]
    fn a_reader_in_the_primary_language_keeps_the_primary_art() {
        let p = pool();
        put(
            &p,
            "item",
            "m1",
            "fr",
            TMDB,
            &TransData {
                title: Some("VF".into()),
                ..TransData::default()
            },
        )
        .unwrap();
        put(
            &p,
            "item",
            "m1",
            "en",
            TMDB,
            &TransData {
                title: Some("EN".into()),
                poster_url: Some("/en.webp".into()),
                ..TransData::default()
            },
        )
        .unwrap();

        let fr = resolve_one(&p, "item", "m1", "fr").unwrap().unwrap();

        assert_eq!(fr.poster_url, None);
    }

    #[test]
    fn a_row_written_before_the_payload_grew_counts_as_stale() {
        let p = pool();
        for lang in ["fr", "en"] {
            put(
                &p,
                "item",
                "m1",
                lang,
                TMDB,
                &TransData {
                    title: Some(lang.into()),
                    ..TransData::default()
                },
            )
            .unwrap();
        }

        let stale = stale_langs(&p, "item", "m1", &["fr", "en"]).unwrap();
        assert_eq!(stale.len(), 2);

        put(
            &p,
            "item",
            "m1",
            "en",
            TMDB,
            &TransData {
                title: Some("EN".into()),
                rev: REV,
                ..TransData::default()
            },
        )
        .unwrap();

        assert_eq!(
            stale_langs(&p, "item", "m1", &["fr", "en"]).unwrap(),
            ["fr"]
        );
    }

    #[test]
    fn the_poster_follows_the_reader_and_the_backdrop_does_not() {
        let p = pool();
        put(
            &p,
            "item",
            "m1",
            "fr",
            TMDB,
            &TransData {
                title: Some("VF".into()),
                ..TransData::default()
            },
        )
        .unwrap();
        put(
            &p,
            "item",
            "m1",
            "en",
            TMDB,
            &TransData {
                title: Some("EN".into()),
                poster_url: Some("/en.webp".into()),
                logo_url: Some("/en-logo.png".into()),
                ..TransData::default()
            },
        )
        .unwrap();

        let en = resolve_one(&p, "item", "m1", "en").unwrap().unwrap();
        assert_eq!(en.poster_url.as_deref(), Some("/en.webp"));
        assert_eq!(en.logo_url.as_deref(), Some("/en-logo.png"));

        let fr = resolve_one(&p, "item", "m1", "fr").unwrap().unwrap();
        assert_eq!(fr.poster_url, None);
        assert_eq!(fr.logo_url, None);
    }

    #[test]
    fn a_reader_costs_two_rows_however_many_languages_the_server_stores() {
        let p = pool();
        for lang in ["en", "fr", "de", "ja", "pt", "es", "it", "nl"] {
            put(&p, "show", "s1", lang, TMDB, &td(lang)).unwrap();
        }

        let conn = p.get().unwrap();
        let served = load_langs(&conn, "show", &["s1"], &then_english(&["fr"])).unwrap();

        let langs = &served["s1"];
        assert_eq!(langs.len(), 2);
        assert!(langs.contains_key("fr"));
        assert!(langs.contains_key("en"));
    }

    #[test]
    fn resolve_many_all_for_kind_and_load_all() {
        let p = pool();
        put(&p, "show", "s1", "en", TMDB, &td("A en")).unwrap();
        put(&p, "show", "s1", "fr", TMDB, &td("A fr")).unwrap();
        put(&p, "show", "s2", "ja", TMDB, &td("B ja")).unwrap();
        put(&p, "item", "s1", "en", TMDB, &td("other kind")).unwrap();

        let conn = p.get().unwrap();
        let many = resolve_many(&conn, "show", &["s1", "s2", "ghost"], "fr").unwrap();
        assert_eq!(many.len(), 1);
        assert_eq!(many["s1"].title.as_deref(), Some("A fr"));
        assert!(!many.contains_key("s2"));
        drop(conn);

        let all = all_for_kind(&p, "show").unwrap();
        assert_eq!(all["s1"].len(), 2);
        assert_eq!(all["s2"].len(), 1);
        assert!(!all.contains_key("ghost"));

        let loaded = load_all(&p, "show", &["s1"]).unwrap();
        let by_lang = &loaded["s1"];
        assert_eq!(by_lang.len(), 2);
        assert_eq!(by_lang["en"].title.as_deref(), Some("A en"));
        assert_eq!(by_lang["fr"].title.as_deref(), Some("A fr"));
    }

    #[test]
    fn a_table_that_is_no_longer_there_surfaces_as_an_error_rather_than_silence() {
        let p = pool();
        p.sql("DROP TABLE translations");

        assert!(put(&p, "show", "s1", "en", TMDB, &td("A")).is_err());
        let conn = p.get().unwrap();
        assert!(delete_all(&conn, "show", "s1").is_err());
        assert!(resolve_many(&conn, "show", &["s1"], "fr").is_err());
    }

    #[test]
    fn delete_all_removes_every_language() {
        let p = pool();
        put(&p, "show", "s1", "en", TMDB, &td("A")).unwrap();
        put(&p, "show", "s1", "fr", TMDB, &td("B")).unwrap();
        let conn = p.get().unwrap();
        delete_all(&conn, "show", "s1").unwrap();
        drop(conn);
        assert!(resolve_one(&p, "show", "s1", "fr").unwrap().is_none());
        assert!(load_all(&p, "show", &["s1"]).unwrap().is_empty());
    }
}
