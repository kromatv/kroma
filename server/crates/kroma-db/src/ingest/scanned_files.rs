//! The file rows a scan writes, and the probe data an unchanged file keeps.

use std::collections::HashMap;

use anyhow::Result;
use rusqlite::{params, OptionalExtension, Statement, ToSql, Transaction};
use serde::Serialize;

use kroma_domain::{MediaFile, MediaItem};

use super::renamed::{follow_file, Renamed};

const SCANNED_COLUMNS_MOVED: &str = "files.id IS NOT excluded.id \
    OR files.item_id IS NOT excluded.item_id OR files.rel_path IS NOT excluded.rel_path \
    OR files.container IS NOT excluded.container OR files.size IS NOT excluded.size \
    OR files.mtime IS NOT excluded.mtime OR files.edition IS NOT excluded.edition";

const PROBE_COLUMNS_SET: &str = "files.probed IS NOT 0 OR files.unreadable IS NOT NULL \
    OR files.duration_ms IS NOT NULL OR files.v_codec IS NOT NULL \
    OR files.v_width IS NOT NULL OR files.v_height IS NOT NULL OR files.v_hdr IS NOT NULL \
    OR files.v_bit_depth IS NOT NULL OR files.a_codec IS NOT NULL \
    OR files.a_channels IS NOT NULL OR files.a_language IS NOT NULL \
    OR files.subtitles IS NOT '[]' OR files.audio_tracks IS NOT '[]' \
    OR files.v_hdr_format IS NOT NULL OR files.v_dv_profile IS NOT NULL \
    OR files.v_color_primaries IS NOT NULL OR files.v_color_transfer IS NOT NULL \
    OR files.v_color_matrix IS NOT NULL";

const STORED: &str = "SELECT probed != 0 AND size IS ?2 AND mtime IS ?3, item_id \
     FROM files WHERE abs_path = ?1";

const KEEP: &str = "INSERT INTO files (id,item_id,abs_path,rel_path,container,size,mtime,edition) \
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8) \
     ON CONFLICT(abs_path) DO UPDATE SET \
         id=excluded.id, item_id=excluded.item_id, rel_path=excluded.rel_path, \
         container=excluded.container, size=excluded.size, mtime=excluded.mtime, \
         edition=excluded.edition";

const PROBE_COLUMNS_CLEARED: &str = "probed=0, duration_ms=NULL, v_codec=NULL, v_width=NULL, \
     v_height=NULL, v_hdr=NULL, v_bit_depth=NULL, a_codec=NULL, a_channels=NULL, \
     a_language=NULL, subtitles='[]', audio_tracks='[]', unreadable=NULL, \
     v_hdr_format=NULL, v_dv_profile=NULL, v_color_primaries=NULL, \
     v_color_transfer=NULL, v_color_matrix=NULL";

// Pre-probed files (demo/seed content) skip the phase-2 probe pass.
const PREPROBED: &str = "INSERT INTO files (id,item_id,abs_path,rel_path,container,size,mtime,edition,probed,\
         duration_ms,v_codec,v_width,v_height,v_hdr,v_bit_depth,a_codec,a_channels,a_language,subtitles,audio_tracks,\
         v_hdr_format,v_dv_profile,v_color_primaries,v_color_transfer,v_color_matrix) \
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,1,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24) \
     ON CONFLICT(abs_path) DO UPDATE SET \
         id=excluded.id, item_id=excluded.item_id, rel_path=excluded.rel_path, \
         container=excluded.container, size=excluded.size, mtime=excluded.mtime, \
         edition=excluded.edition, probed=1, duration_ms=excluded.duration_ms, \
         v_codec=excluded.v_codec, v_width=excluded.v_width, v_height=excluded.v_height, \
         v_hdr=excluded.v_hdr, v_bit_depth=excluded.v_bit_depth, a_codec=excluded.a_codec, \
         a_channels=excluded.a_channels, a_language=excluded.a_language, subtitles=excluded.subtitles, \
         audio_tracks=excluded.audio_tracks, unreadable=NULL, \
         v_hdr_format=excluded.v_hdr_format, v_dv_profile=excluded.v_dv_profile, \
         v_color_primaries=excluded.v_color_primaries, v_color_transfer=excluded.v_color_transfer, \
         v_color_matrix=excluded.v_color_matrix";

struct FileStatements<'tx> {
    tx: &'tx Transaction<'tx>,
    stored: Statement<'tx>,
    keep: Statement<'tx>,
    reset: Statement<'tx>,
    preprobed: Statement<'tx>,
}

struct ScannedFile<'a> {
    item: &'a str,
    file: &'a MediaFile,
    path: &'a str,
    size: Option<i64>,
    mtime: Option<i64>,
}

impl ScannedFile<'_> {
    fn columns(&self) -> [&dyn ToSql; 8] {
        [
            &self.file.id,
            &self.item,
            &self.path,
            &self.file.rel_path,
            &self.file.container,
            &self.size,
            &self.mtime,
            &self.file.edition,
        ]
    }
}

struct StoredFile {
    probe_holds: bool,
    item: String,
}

pub(super) fn sync_files<'a>(
    tx: &Transaction,
    items: impl IntoIterator<Item = &'a MediaItem>,
    mtimes: &HashMap<String, Option<i64>>,
) -> Result<usize> {
    let mut statements = FileStatements::prepare(tx)?;
    let mut written = 0;
    for item in items {
        for file in &item.files {
            let Some(path) = file.abs_path.as_deref() else {
                continue;
            };
            written += statements.write(&ScannedFile {
                item: &item.id,
                file,
                path,
                size: file.size.map(|size| size as i64),
                mtime: mtimes.get(&file.id).copied().flatten(),
            })?;
        }
    }
    Ok(written)
}

impl<'tx> FileStatements<'tx> {
    fn prepare(tx: &'tx Transaction) -> Result<Self> {
        Ok(Self {
            tx,
            stored: tx.prepare(STORED)?,
            keep: tx.prepare(&format!("{KEEP} WHERE {SCANNED_COLUMNS_MOVED}"))?,
            reset: tx.prepare(&format!(
                "{KEEP}, {PROBE_COLUMNS_CLEARED} WHERE {SCANNED_COLUMNS_MOVED} OR {PROBE_COLUMNS_SET}"
            ))?,
            preprobed: tx.prepare(PREPROBED)?,
        })
    }

    fn write(&mut self, scanned: &ScannedFile) -> Result<usize> {
        if scanned.file.probed {
            return self.write_probed(scanned);
        }
        let stored = self
            .stored
            .query_row(params![scanned.path, scanned.size, scanned.mtime], |row| {
                Ok(StoredFile {
                    probe_holds: row.get(0)?,
                    item: row.get(1)?,
                })
            })
            .optional()?;
        let written = self.write_unprobed(scanned, stored.as_ref())?;
        if let Some(stored) = stored.filter(|stored| stored.item != scanned.item) {
            let title = Renamed {
                before: &stored.item,
                now: scanned.item,
            };
            follow_file(self.tx, &title)?;
        }
        Ok(written)
    }

    fn write_unprobed(
        &mut self,
        scanned: &ScannedFile,
        stored: Option<&StoredFile>,
    ) -> Result<usize> {
        let statement = if stored.is_some_and(|stored| stored.probe_holds) {
            &mut self.keep
        } else {
            &mut self.reset
        };
        Ok(statement.execute(scanned.columns())?)
    }

    fn write_probed(&mut self, scanned: &ScannedFile) -> Result<usize> {
        let file = scanned.file;
        let video = file.video.as_ref();
        let audio = file.audio.as_ref();
        let color = video.and_then(|video| video.color.as_ref());
        let probe = params![
            file.duration_ms.map(|duration| duration as i64),
            video.map(|video| &video.codec),
            video.and_then(|video| video.width),
            video.and_then(|video| video.height),
            video.map(|video| video.hdr as i64),
            video.and_then(|video| video.bit_depth),
            audio.map(|audio| &audio.codec),
            audio.and_then(|audio| audio.channels),
            audio.and_then(|audio| audio.language.as_ref()),
            as_json(&file.subtitles),
            as_json(&file.audio_tracks),
            video.and_then(|video| Some(video.hdr_format?.as_str())),
            video.and_then(|video| video.dolby_vision_profile),
            color.and_then(|color| color.primaries.as_ref()),
            color.and_then(|color| color.transfer.as_ref()),
            color.and_then(|color| color.matrix.as_ref()),
        ];
        Ok(self
            .preprobed
            .execute([&scanned.columns(), probe].concat().as_slice())?)
    }
}

fn as_json(tracks: &impl Serialize) -> String {
    serde_json::to_string(tracks).unwrap_or_else(|_| "[]".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ingest::test_support::*;
    use crate::{item_has_probed_file, sync_all, unprobed_files};

    #[test]
    fn sync_preprobed_file_stores_streams_directly() {
        let p = pool();
        let items = vec![movie(
            "m1",
            "Demo",
            "lib",
            vec![file("f1", "demo://m1", true)],
        )];
        sync_all(&p, &[lib("lib")], &[], &items, &mtimes_of(&items, 100)).unwrap();
        assert!(item_has_probed_file(&p, "m1").unwrap());
        assert!(unprobed_files(&p).unwrap().is_empty());
        let got = crate::get_item(&p, "m1").unwrap().unwrap();
        assert_eq!(got.video.map(|v| v.codec), Some("hevc".to_string()));
        assert!(got.abs_path.is_none());
    }

    #[test]
    fn a_file_with_no_path_on_the_disk_is_not_written() {
        let p = pool();
        let nowhere = MediaFile {
            abs_path: None,
            ..file("f1", "/media/m1.mkv", false)
        };
        let items = vec![movie("m1", "Dune", "lib", vec![nowhere])];

        sync_all(&p, &[lib("lib")], &[], &items, &HashMap::new()).unwrap();

        assert!(unprobed_files(&p).unwrap().is_empty());
    }

    #[test]
    fn a_scan_that_cannot_read_what_it_stored_before_fails() {
        let p = pool();
        let items = vec![movie("m1", "Dune", "lib", vec![file("f1", "/media/m1.mkv", false)])];
        sync_all(&p, &[lib("lib")], &[], &items, &HashMap::new()).unwrap();
        p.sql(
            "PRAGMA foreign_keys = OFF; UPDATE files SET item_id = x'00'; \
             PRAGMA foreign_keys = ON;",
        );

        assert!(sync_all(&p, &[lib("lib")], &[], &items, &HashMap::new()).is_err());
    }

    #[test]
    fn a_scan_that_cannot_write_a_file_fails_on_both_the_probed_and_unprobed_paths() {
        let p = pool();
        p.sql(
            "CREATE TRIGGER no_file_insert BEFORE INSERT ON files \
                 BEGIN SELECT RAISE(ABORT, 'refused'); END",
        );

        for probed in [false, true] {
            let items = vec![movie(
                "m1",
                "Dune",
                "lib",
                vec![file("f1", "/media/m1.mkv", probed)],
            )];
            assert!(
                sync_all(&p, &[lib("lib")], &[], &items, &HashMap::new()).is_err(),
                "probed = {probed}"
            );
        }
    }
}
