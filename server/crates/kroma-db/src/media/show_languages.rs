//! The languages each show's episodes are heard and read in.

use std::collections::{BTreeMap, HashMap};

use anyhow::Result;
use rusqlite::{Connection, Row};
use serde::de::DeserializeOwned;
use serde::Deserialize;

use kroma_domain::{ShowLanguages, TrackLanguages};

use crate::Pool;

const IN_FILES: &str = "\
SELECT i.show_id, i.id, f.a_language, f.audio_tracks, f.subtitles, f.external_subtitle_languages \
  FROM items i JOIN files f ON f.item_id = i.id \
 WHERE i.show_id IS NOT NULL AND i.absent_since IS NULL";

const DOWNLOADED: &str = "\
SELECT i.show_id, i.id, d.language \
  FROM downloaded_subtitles d JOIN items i ON i.id = d.item_id \
 WHERE i.show_id IS NOT NULL AND i.absent_since IS NULL";

type Episodes = BTreeMap<String, TrackLanguages>;

#[derive(Default)]
struct Shows(HashMap<String, Episodes>);

#[derive(Deserialize)]
struct Track {
    language: Option<String>,
}

/// Every table [`show_languages`] reads: a write to one can change a show's
/// languages.
pub const SHOW_LANGUAGES_FROM: &[&str] = &["items", "files", "downloaded_subtitles"];

/// Each show's [`ShowLanguages`], over the files of the episodes it still
/// has. A show with no file is absent.
pub fn show_languages(pool: &Pool) -> Result<HashMap<String, ShowLanguages>> {
    let conn = pool.get()?;
    let mut shows = Shows::default();
    shows.read(&conn, IN_FILES, in_a_file)?;
    shows.read(&conn, DOWNLOADED, downloaded)?;
    Ok(shows.named())
}

impl Shows {
    fn read(
        &mut self,
        conn: &Connection,
        sql: &str,
        add: fn(&mut TrackLanguages, &Row<'_>) -> rusqlite::Result<()>,
    ) -> rusqlite::Result<()> {
        let mut stmt = conn.prepare(sql)?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let episodes = self.0.entry(row.get(0)?).or_default();
            add(episodes.entry(row.get(1)?).or_default(), row)?;
        }
        Ok(())
    }

    fn named(self) -> HashMap<String, ShowLanguages> {
        let of_a_show = |(show, episodes): (String, Episodes)| {
            (show, ShowLanguages::of_episodes(episodes.into_values()))
        };
        self.0.into_iter().map(of_a_show).collect()
    }
}

fn in_a_file(episode: &mut TrackLanguages, row: &Row<'_>) -> rusqlite::Result<()> {
    episode.hear(row.get::<_, Option<String>>(2)?.as_deref());
    for track in listed::<Track>(row, 3)? {
        episode.hear(track.language.as_deref());
    }
    for track in listed::<Track>(row, 4)? {
        episode.read(track.language.as_deref());
    }
    for language in listed::<String>(row, 5)? {
        episode.read(Some(&language));
    }
    Ok(())
}

fn downloaded(episode: &mut TrackLanguages, row: &Row<'_>) -> rusqlite::Result<()> {
    episode.read(row.get::<_, Option<String>>(2)?.as_deref());
    Ok(())
}

fn listed<T: DeserializeOwned>(row: &Row<'_>, column: usize) -> rusqlite::Result<Vec<T>> {
    let json: String = row.get(column)?;
    Ok(serde_json::from_str(&json).unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use rusqlite::{Connection, params};

    use super::*;
    use crate::media::test_support::*;

    fn seed_episode(conn: &Connection, id: &str, audio: &str, subtitles: &str) {
        conn.execute(
            "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
             VALUES (?1,'episode','Ep','mkv','lib','s1',1,1,'t')",
            params![id],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO files (id,item_id,abs_path,container,probed,a_language,audio_tracks,subtitles) \
             VALUES (?1,?1,?2,'mkv',1,NULL,?3,?4)",
            params![id, format!("/media/{id}.mkv"), audio, subtitles],
        )
        .unwrap();
    }

    #[test]
    fn a_show_is_heard_and_read_in_every_language_any_of_its_episodes_has() {
        let p = pool();
        let conn = p.get().unwrap();
        p.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t'); \
             INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');",
        );
        seed_episode(
            &conn,
            "e1",
            r#"[{"codec":"aac","channels":2,"language":"jpn"}]"#,
            r#"[{"codec":"subrip","language":"fre"}]"#,
        );
        seed_episode(
            &conn,
            "e2",
            r#"[{"codec":"aac","channels":2,"language":"eng"},{"codec":"aac","channels":2}]"#,
            r#"[{"codec":"subrip","language":"fre"},{"codec":"ass","language":"eng"}]"#,
        );
        seed_episode(
            &conn,
            "e3",
            r#"[{"codec":"aac","channels":2,"language":"ger"}]"#,
            "[]",
        );
        p.sql("UPDATE items SET absent_since = 1 WHERE id = 'e3'");
        seed_movie(&conn, "m1", "Film", "lib");
        drop(conn);

        let languages = show_languages(&p).unwrap();

        assert_eq!(languages.len(), 1);
        assert_eq!(languages["s1"].all.audio, ["eng", "jpn"]);
        assert_eq!(languages["s1"].all.subtitles, ["eng", "fre"]);
    }

    #[test]
    fn each_episode_keeps_its_own_languages_beside_the_show_s() {
        let p = pool();
        let conn = p.get().unwrap();
        p.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t'); \
             INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');",
        );
        seed_episode(
            &conn,
            "e1",
            r#"[{"codec":"aac","channels":2,"language":"eng"}]"#,
            "[]",
        );
        seed_episode(
            &conn,
            "e2",
            r#"[{"codec":"aac","channels":2,"language":"jpn"}]"#,
            r#"[{"codec":"subrip","language":"fre"}]"#,
        );
        drop(conn);

        let languages = show_languages(&p).unwrap();

        let episodes: Vec<_> = languages["s1"]
            .episodes
            .iter()
            .map(|e| (e.audio.clone(), e.subtitles.clone()))
            .collect();
        assert_eq!(
            episodes,
            [
                (vec!["eng".to_string()], vec![]),
                (vec!["jpn".to_string()], vec!["fre".to_string()]),
            ]
        );
    }

    #[test]
    fn a_subtitle_downloaded_for_an_episode_counts_for_that_episode() {
        let p = pool();
        let conn = p.get().unwrap();
        p.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t'); \
             INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');",
        );
        seed_episode(
            &conn,
            "e1",
            r#"[{"codec":"aac","channels":2,"language":"eng"}]"#,
            "[]",
        );
        p.sql(
            "INSERT INTO downloaded_subtitles (id,item_id,language,label,provider,path,created_at) \
             VALUES ('d1','e1','spa','Spanish','opensubtitles','/data/d1.vtt','t')",
        );
        drop(conn);

        let languages = show_languages(&p).unwrap();

        assert_eq!(languages["s1"].all.subtitles, ["spa"]);
        assert_eq!(languages["s1"].episodes[0].subtitles, ["spa"]);
    }

    #[test]
    fn a_subtitle_file_beside_an_episode_counts_for_that_episode() {
        let p = pool();
        let conn = p.get().unwrap();
        p.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t'); \
             INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');",
        );
        seed_episode(&conn, "e1", "[]", "[]");
        seed_episode(&conn, "e2", "[]", "[]");
        p.sql(
            "UPDATE files SET external_subtitle_languages = '[\"en\",\"pt\"]' WHERE item_id = 'e2'",
        );
        drop(conn);

        let languages = show_languages(&p).unwrap();

        assert_eq!(languages["s1"].all.subtitles, ["en", "pt"]);
        assert_eq!(languages["s1"].episodes.len(), 1);
    }

    #[test]
    fn a_file_whose_tracks_do_not_read_is_heard_in_the_language_of_its_first_one() {
        let p = pool();
        let conn = p.get().unwrap();
        p.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t'); \
             INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');",
        );
        seed_episode(&conn, "e1", "[", r#"[{"codec":"subrip","language":"fre"}]"#);
        p.sql("UPDATE files SET a_language = 'ita'");
        drop(conn);

        let languages = show_languages(&p).unwrap();

        assert_eq!(languages["s1"].all.audio, ["ita"]);
        assert_eq!(languages["s1"].all.subtitles, ["fre"]);
    }

    #[test]
    fn the_languages_error_when_the_file_table_is_gone() {
        let p = pool();
        p.sql("DROP TABLE files");

        assert!(show_languages(&p).is_err());
    }
}
