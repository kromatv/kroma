use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use std::time::Duration;

use tracing::warn;

use super::recipe::Recipe;
use super::{lock, shelf, Store};
use crate::ffmpeg_gate;
use crate::ffmpeg_run::run_capturing_cancellable;
use crate::hls::progress;
use crate::page_cache;

const LONGEST: Duration = Duration::from_secs(24 * 3600);

pub(super) fn start(store: Arc<Store>, key: String, recipe: Recipe) {
    let (left, named) = (store.clone(), key.clone());
    let spawned = std::thread::Builder::new()
        .name("offline-prepare".to_owned())
        .spawn(move || {
            shelf::remove(&shelf::leaving(&store.root, &key));
            let outcome = make(&store, &key, &recipe);
            store.finish(&key, outcome);
        });
    if let Err(error) = spawned {
        left.finish(&named, Err(error.to_string()));
    }
}

fn make(store: &Store, key: &str, recipe: &Recipe) -> Result<(), String> {
    let _turn = lock(&store.turn);
    let work = shelf::work(&store.root, key);
    std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    let made = attempt(store, key, recipe)
        .or_else(|error| match recipe.in_software() {
            Some(software) => {
                warn!(key, %error, "the encoder device could not make a download; the CPU makes it");
                attempt(store, key, &software)
            }
            None => Err(error),
        })
        .or_else(|error| match recipe.without_subtitles() {
            Some(plain) => {
                warn!(key, %error, "a download could not carry its subtitles; it is made without them");
                attempt(store, key, &plain)
            }
            None => Err(error),
        });
    let kept = made.and_then(|(out, pass)| {
        shelf::keep(&out, &shelf::finished(&store.root, key), pass).map_err(|e| e.to_string())
    });
    let _ = std::fs::remove_dir_all(&work);
    kept
}

fn attempt(store: &Store, key: &str, recipe: &Recipe) -> Result<(PathBuf, u64), String> {
    let pass = store.begin_pass(key);
    let out = shelf::written(&store.root, key, pass);
    let work = shelf::work(&store.root, key);
    let mut cmd = Command::new("ffmpeg");
    cmd.arg("-y")
        .args(recipe.args())
        .arg("-progress")
        .arg(work.join(progress::FILE))
        .args(["-stats_period", "2"])
        .arg(&out);
    ffmpeg_gate::behind_playback(&mut cmd);
    let _read = page_cache::release_while_reading(&recipe.input);
    let _written = page_cache::release_while_writing(&out);
    run_capturing_cancellable(cmd, LONGEST, recipe.footprint, &|| false).map(|()| (out, pass))
}
