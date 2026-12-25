//! Row mappers for the shared `users` / `files` / `items` shapes.

use rusqlite::Row;

use kroma_domain::{
    AudioStream, ColorInfo, HdrFormat, Kind, LibraryScope, MediaFile, MediaItem, Metadata,
    Permission, SubtitleTrack, User, VideoStream,
};

/// Parse a stored `metadata` JSON blob into [`Metadata`]; tolerant of nulls and
/// stale shapes (returns `None`).
pub(crate) fn parse_metadata(json: Option<String>) -> Option<Metadata> {
    json.and_then(|j| serde_json::from_str::<Metadata>(&j).ok())
}

/// Map a row of
/// `id,email,username,avatar_url,created_at,permissions,language,has_pin,audio_language,subtitle_language,libraries`
/// to a [`User`]. Column 7 is a boolean (`pin_hash IS NOT NULL`) every SELECT
/// that feeds this must project cols 0..=10 (the password-hash lookups carry them
/// before their trailing `password_hash`). Column 6 is read as `language`; the
/// admin members query repurposes it for `last_seen` (which the caller re-reads
/// itself).
pub(crate) fn row_to_user(r: &Row) -> rusqlite::Result<User> {
    Ok(User {
        id: r.get(0)?,
        email: r.get::<_, Option<String>>(1)?.unwrap_or_default(),
        username: r.get(2)?,
        avatar_url: r.get(3)?,
        created_at: r.get(4)?,
        permissions: parse_permissions(&r.get::<_, String>(5)?),
        language: r.get(6)?,
        has_pin: r.get(7)?,
        audio_language: r.get(8)?,
        subtitle_language: r.get(9)?,
        libraries: parse_library_scope(r.get::<_, Option<String>>(10)?),
    })
}

/// Parse a stored `libraries` JSON array of library ids. A `NULL` column, and a
/// blob that no longer parses, both read as [`LibraryScope::All`]: a grant that
/// cannot be read must not be the reason a household loses its own media.
pub(crate) fn parse_library_scope(json: Option<String>) -> LibraryScope {
    match json {
        Some(raw) => serde_json::from_str::<Vec<String>>(&raw)
            .map(LibraryScope::Only)
            .unwrap_or(LibraryScope::All),
        None => LibraryScope::All,
    }
}

pub(crate) fn stored_library_scope(scope: &LibraryScope) -> serde_json::Result<Option<String>> {
    match scope {
        LibraryScope::All => Ok(None),
        LibraryScope::Only(ids) => serde_json::to_string(ids).map(Some),
    }
}

/// Parse a stored `permissions` JSON array of string keys, dropping any unknown
/// keys (tolerant forward-compat). Falls back to `[Playback]` on malformed JSON.
pub(crate) fn parse_permissions(json: &str) -> Vec<Permission> {
    match serde_json::from_str::<Vec<String>>(json) {
        Ok(keys) => keys.iter().filter_map(|k| Permission::parse(k)).collect(),
        Err(_) => vec![Permission::Playback],
    }
}

// Build a [`MediaFile`] from a row selected with [`FILE_COLS`].
pub(crate) fn row_to_file(r: &Row) -> rusqlite::Result<MediaFile> {
    Ok(MediaFile {
        id: r.get(0)?,
        rel_path: r.get(1)?,
        container: r.get(2)?,
        size: r.get::<_, Option<i64>>(3)?.map(|s| s as u64),
        edition: r.get(4)?,
        probed: r.get(5)?,
        duration_ms: r.get::<_, Option<i64>>(6)?.map(|d| d as u64),
        abs_path: r.get(16)?,
        unreadable: r.get(18)?,
        ..row_to_streams(r)?
    })
}

fn row_to_streams(r: &Row) -> rusqlite::Result<MediaFile> {
    let audio_tracks = parse_audio_tracks(&r.get::<_, String>(17)?);
    let audio = match audio_tracks.first() {
        Some(first) => Some(first.clone()),
        None => audio_without_tracks(r)?,
    };
    Ok(MediaFile {
        video: row_to_video(r)?,
        audio,
        audio_tracks,
        subtitles: serde_json::from_str(&r.get::<_, String>(15)?).unwrap_or_default(),
        ..MediaFile::default()
    })
}

fn parse_audio_tracks(json: &str) -> Vec<AudioStream> {
    let mut tracks: Vec<AudioStream> = serde_json::from_str(json).unwrap_or_default();
    for track in tracks.iter_mut().filter(|t| t.region.is_none()) {
        track.region = kroma_primitives::language::track_region(
            track.language.as_deref(),
            track.title.as_deref(),
        );
    }
    tracks
}

fn row_to_video(r: &Row) -> rusqlite::Result<Option<VideoStream>> {
    let Some(codec) = r.get(7)? else {
        return Ok(None);
    };
    let hdr_format: Option<String> = r.get(19)?;
    Ok(Some(VideoStream {
        codec,
        width: r.get(8)?,
        height: r.get(9)?,
        hdr: r.get::<_, Option<bool>>(10)? == Some(true),
        bit_depth: r.get(11)?,
        hdr_format: hdr_format.as_deref().and_then(HdrFormat::parse),
        dolby_vision_profile: r.get(20)?,
        color: row_to_color(r)?,
    }))
}

fn row_to_color(r: &Row) -> rusqlite::Result<Option<ColorInfo>> {
    let color = ColorInfo {
        primaries: r.get(21)?,
        transfer: r.get(22)?,
        matrix: r.get(23)?,
    };
    Ok((!color.is_empty()).then_some(color))
}

// A row probed before `audio_tracks` existed holds its only track in columns.
fn audio_without_tracks(r: &Row) -> rusqlite::Result<Option<AudioStream>> {
    let Some(codec) = r.get(12)? else {
        return Ok(None);
    };
    Ok(Some(AudioStream {
        codec,
        channels: r.get(13)?,
        language: r.get(14)?,
        default: true,
        ..AudioStream::default()
    }))
}

/// Build a [`MediaItem`] base from a row selected with [`ITEM_COLS`]. The
/// representative stream fields and `files[]` are filled in afterwards by
/// [`attach_files`]; the legacy `items.v_bit_depth`/`a_*` columns are ignored
/// (stream data lives on `files`).
pub(crate) fn row_to_item(r: &Row) -> rusqlite::Result<MediaItem> {
    let subs_json: String = r.get(10)?;
    let subtitles: Vec<SubtitleTrack> = serde_json::from_str(&subs_json).unwrap_or_default();

    let metadata = parse_metadata(r.get(21)?);

    Ok(MediaItem {
        id: r.get(0)?,
        kind: parse_kind(&r.get::<_, String>(1)?),
        title: r.get(2)?,
        year: r.get(3)?,
        duration_ms: r.get::<_, Option<i64>>(4)?.map(|d| d as u64),
        container: r.get(5)?,
        subtitles,
        library: r.get(11)?,
        show_id: r.get(12)?,
        show_title: r.get(13)?,
        season: r.get(14)?,
        episode: r.get(15)?,
        episode_end: r.get(16)?,
        episode_title: r.get(17)?,
        rel_path: r.get(18)?,
        abs_path: r.get(19)?,
        added_at: r.get(20)?,
        metadata,
        ..MediaItem::default()
    })
}

pub(crate) fn parse_kind(s: &str) -> Kind {
    match s {
        "episode" => Kind::Episode,
        "video" => Kind::Video,
        _ => Kind::Movie,
    }
}

#[cfg(test)]
mod row_tests {
    use super::*;
    use crate::FILE_COLS;

    #[test]
    fn permissions_that_are_not_a_json_array_fall_back_to_playback_alone() {
        assert_eq!(
            parse_permissions(r#"["playback","users.manage"]"#),
            vec![Permission::Playback, Permission::UsersManage]
        );
        assert_eq!(
            parse_permissions(r#"["playback","modules.manage"]"#),
            vec![Permission::Playback]
        );
        assert_eq!(parse_permissions("not json"), vec![Permission::Playback]);
        assert_eq!(parse_permissions(""), vec![Permission::Playback]);
    }

    #[test]
    fn a_library_grant_that_cannot_be_read_reads_as_every_library() {
        assert_eq!(parse_library_scope(None), LibraryScope::All);
        assert_eq!(
            parse_library_scope(Some("not json".into())),
            LibraryScope::All
        );
        assert_eq!(
            parse_library_scope(Some(r#"["films"]"#.into())),
            LibraryScope::Only(vec!["films".into()])
        );
        assert_eq!(
            parse_library_scope(Some("[]".into())),
            LibraryScope::Only(Vec::new())
        );
    }

    fn film_file(columns: &str, values: &str) -> MediaFile {
        let pool = crate::testing::temp_pool("row-file");
        pool.sql(&format!(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movie','/x','t');\
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('it','movie','F','mkv','lib','t');\
             INSERT INTO files (id,item_id,abs_path,rel_path,container,{columns}) \
             VALUES ('f1','it','/m/a.mkv','a.mkv','mkv',{values});",
        ));
        pool.query_row(&format!("SELECT {FILE_COLS} FROM files"), [], row_to_file)
            .unwrap()
    }

    #[test]
    fn a_picture_is_hdr_and_has_colours_only_where_the_probe_said_so() {
        let graded = film_file("v_codec,v_hdr,v_color_primaries", "'hevc',1,'bt2020'");
        let plain = film_file("v_codec,v_hdr", "'h264',NULL");
        let unprobed = film_file("size", "1");

        assert_eq!(graded.rel_path.as_deref(), Some("a.mkv"));
        let (graded, plain) = (graded.video.unwrap(), plain.video.unwrap());
        assert_eq!((graded.hdr, plain.hdr), (true, false));
        assert_eq!(graded.color.unwrap().primaries.as_deref(), Some("bt2020"));
        assert!(plain.color.is_none());
        assert!(unprobed.video.is_none());
    }

    #[test]
    fn a_file_probed_before_audio_tracks_existed_still_reports_its_audio() {
        let file = film_file(
            "probed,a_codec,a_channels,a_language,audio_tracks",
            "1,'eac3',6,'fr','[]'",
        );
        let audio = file
            .audio
            .expect("the legacy columns stand in for an empty audio_tracks");
        assert_eq!(audio.codec, "eac3");
        assert_eq!(audio.channels, Some(6));
        assert_eq!(audio.language.as_deref(), Some("fr"));
        assert_eq!(audio.index, 0);
        assert!(audio.default);
        assert!(audio.title.is_none());
        assert!(file.audio_tracks.is_empty());
    }
}
