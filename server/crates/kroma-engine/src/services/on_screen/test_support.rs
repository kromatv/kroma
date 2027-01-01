use std::path::Path;
use std::process::Command;
use std::sync::{Arc, OnceLock};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use kroma_on_screen::songs::EVERY;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use super::faces::{self, Faces};
use crate::db::metadata_core::{ITEM, MetaCore, write_core};
use crate::db::soundtracks::empty_at;
use crate::infra::image::images_dir;
use crate::model::CastMember;
use crate::point::Point;
use crate::services::fingerprint::test_support::{episode_wav, melody};
use crate::services::fingerprint::whole;
use crate::state::SharedState;
use crate::test_support::{seed_movie, serve_bytes};

/// The film the soundtrack file written by [`soundtracks_at`] knows.
pub(crate) const NUMBER: &str = "tt0055031";

const SONG_S: f32 = 60.0;
const FLAT_BYTES: usize = 4_000;

/// Writes a soundtrack file at `path` whose one film, [`NUMBER`], has one song.
pub(crate) fn soundtracks_at(path: &Path) {
    let folder = kroma_testing::temp_dir("song");
    let sound = folder.path().join("song.wav");
    episode_wav(&sound, &[melody(7, SONG_S)]);
    let items = whole(&sound, (None, &|| false)).unwrap();
    let print: Vec<u8> = items.iter().step_by(EVERY).flat_map(|item| item.to_le_bytes()).collect();
    let rows = format!(
        "INSERT INTO songs VALUES (7, 'Mean to Me', 'Annette Hanshaw', 60000, x'{}');
         INSERT INTO film_songs VALUES (55031, 7);",
        hex::encode(print)
    );
    empty_at(path).execute_batch(&rows).unwrap();
}

/// Seeds the film `id`, of number [`NUMBER`], which plays the song of
/// [`soundtracks_at`] from its twentieth second to its eightieth.
pub(crate) fn seed_film_with_a_song(state: &SharedState, id: &str) {
    let path = state.config.data_dir.join(format!("{id}.wav"));
    episode_wav(&path, &[melody(1, 20.0), melody(7, SONG_S), melody(2, 20.0)]);
    seed_movie(state, id);
    let path = path.display();
    state.sql(&format!(
        "UPDATE items SET abs_path = '{path}' WHERE id = '{id}';
         UPDATE files SET abs_path = '{path}', probed = 1 WHERE item_id = '{id}';
         INSERT INTO metadata_core (subject_kind, subject_id, imdb_id, updated_at)
             VALUES ('item', '{id}', '{NUMBER}', 1);"
    ));
}

/// A feed whose `soundtracks` release holds `file`, said to hash to `sha256` or to what
/// it does.
pub(crate) fn published(file: Vec<u8>, sha256: Option<String>) -> String {
    let sha256 = sha256.unwrap_or_else(|| hex::encode(Sha256::digest(&file)));
    let base = Arc::new(OnceLock::<String>::new());
    let known = Arc::clone(&base);
    let (url, _) = serve_bytes(move |path| match path {
        "/soundtracks.db" => (200, file.clone()),
        "/tags/soundtracks" => {
            let release = json!({
                "tag_name": "soundtracks",
                "html_url": "",
                "assets": [{
                    "name": "soundtracks.db",
                    "browser_download_url": format!("{}/soundtracks.db", known.get().unwrap()),
                    "digest": format!("sha256:{sha256}"),
                }],
            });
            (200, release.to_string().into_bytes())
        }
        _ => (404, Vec::new()),
    });
    base.set(url.clone()).unwrap();
    url
}

/// A module that knows the faces of [`seed_film_with_a_face`]: Cary Grant's on its
/// moving pictures, and that of each portrait seeded with it.
pub(crate) fn faces() -> Faces {
    Faces::new(Point::stub(faces::POINT, |method, ask| match method {
        "meta" => Some(json!({ "model": "test", "alike": 0.5 })),
        _ => {
            let pictures = ask["pictures"].as_array()?.iter();
            Some(pictures.map(|picture| on(picture.as_str().unwrap_or_default())).collect())
        }
    }))
}

fn on(picture: &str) -> Value {
    let face = |width: f32, vector: [f32; 2]| json!({ "width": width, "height": 0.5, "vector": vector });
    match STANDARD.decode(picture).unwrap_or_default() {
        name if name == b"Cary Grant" => json!([face(0.1, [0.0, 1.0]), face(0.4, [1.0, 0.0])]),
        name if name == b"Audrey Hepburn" => json!([face(0.4, [0.0, 1.0])]),
        picture if picture.len() > FLAT_BYTES => json!([face(0.2, [0.9, 0.1])]),
        _ => json!([]),
    }
}

/// Seeds the film `id` of 48 seconds, one colour until its twenty-fourth and moving
/// pictures after it, with a cast of three, two of whom have a portrait.
pub(crate) fn seed_film_with_a_face(state: &SharedState, id: &str) {
    let path = state.config.data_dir.join(format!("{id}.mp4"));
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(["-f", "lavfi", "-i", "color=navy:size=320x180:rate=5:duration=24"])
        .args(["-f", "lavfi", "-i", "testsrc=size=320x180:rate=5:duration=24"])
        .args(["-filter_complex", "[0][1]concat=n=2", "-g", "10", "-pix_fmt", "yuv420p"])
        .arg(&path)
        .status();
    assert!(made.unwrap().success());
    seed_movie(state, id);
    let path = path.display();
    state.sql(&format!(
        "UPDATE items SET abs_path = '{path}' WHERE id = '{id}';
         UPDATE files SET abs_path = '{path}', probed = 1, duration_ms = 48000
             WHERE item_id = '{id}';"
    ));
    let core = MetaCore {
        cast: vec![
            with_a_portrait(state, "Audrey Hepburn"),
            CastMember {
                name: "Nobody Knows".into(),
                ..CastMember::default()
            },
            with_a_portrait(state, "Cary Grant"),
        ],
        ..MetaCore::default()
    };
    write_core(&state.db.get().unwrap(), ITEM, id, &core).unwrap();
}

fn with_a_portrait(state: &SharedState, name: &str) -> CastMember {
    let file = format!("{}.webp", name.replace(' ', "-"));
    let images = images_dir(&state.config.data_dir);
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join(&file), name).unwrap();
    std::fs::write(images.join(format!("{file}.jpg")), name).unwrap();
    CastMember {
        name: name.into(),
        profile_url: Some(format!("/api/images/{file}")),
        ..CastMember::default()
    }
}
