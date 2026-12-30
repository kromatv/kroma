use std::ffi::OsString;
use std::io;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

use tracing::warn;

use super::recipe::{Recipe, Video};
use super::store::{Order, Store};
use super::{light, lock, shelf, shrunk};
use crate::ffmpeg_gate;
use crate::ffmpeg_run::{Broken, Cancel, run_capturing_cancellable};
use crate::hls::{Light, progress};
use crate::page_cache;

const LONGEST: Duration = Duration::from_secs(24 * 3600);

pub(super) fn start(store: Arc<Store>, Order { key, recipe }: Order) {
    let (left, named) = (store.clone(), key.clone());
    let spawned = spawn(move || {
        shelf::remove(&shelf::leaving(&store.root, &key));
        let interest = store.interest_in(&key);
        let is_gone = || interest.as_ref().is_some_and(|interest| interest.is_gone());
        match make(&store, (&key, &recipe), &is_gone) {
            Err(_) if is_gone() => store.drop_job(&key),
            outcome => store.finish(&key, outcome),
        }
    });
    let _ = spawned.map_err(|error| left.finish(&named, Err(error.to_string())));
}

/// Goes through the film of `recipe`, for its download to be sent as it is made.
pub(super) fn learn(store: Arc<Store>, Order { key, recipe }: Order) {
    let (left, named) = (store.clone(), key.clone());
    let spawned = spawn(move || {
        let outcome = store.here.learn(&key, &recipe);
        store.learned(&key, outcome);
    });
    let _ = spawned.map_err(|error| left.learned(&named, Err(error.to_string())));
}

fn spawn(work: impl FnOnce() + Send + 'static) -> io::Result<JoinHandle<()>> {
    std::thread::Builder::new().name("offline-prepare".to_owned()).spawn(work)
}

fn make(
    store: &Store,
    (key, recipe): (&str, &Recipe),
    is_gone: Cancel,
) -> Result<(), String> {
    let _turn = lock(store.turn_for(&recipe.video));
    let work = shelf::work(&store.root, key);
    std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    let made = attempt(store, (key, recipe), is_gone)
        .or_else(|error| match recipe.in_software() {
            Some(software) if !is_gone() => {
                warn!(key, %error, "the encoder device could not make a download; the CPU makes it");
                attempt(store, (key, &software), is_gone)
            }
            _ => Err(error),
        })
        .or_else(|error| match recipe.without_subtitles() {
            Some(plain) if !is_gone() => {
                warn!(key, %error, "a download could not carry its subtitles; it is made without them");
                attempt(store, (key, &plain), is_gone)
            }
            _ => Err(error),
        });
    let kept = made.and_then(|(out, pass)| {
        shelf::keep(&out, &shelf::finished(&store.root, key), pass).map_err(|e| e.to_string())
    });
    let _ = std::fs::remove_dir_all(&work);
    kept
}

fn attempt(
    store: &Store,
    (key, recipe): (&str, &Recipe),
    is_gone: Cancel,
) -> Result<(PathBuf, u64), String> {
    let _read = page_cache::release_while_reading(&recipe.input);
    if let Video::Light(light) = &recipe.video {
        return make_light(store, (key, recipe, light), is_gone);
    }
    if let Video::Shrunk(_) = &recipe.video {
        match shrunk::make(store, (key, recipe), is_gone) {
            Err(error) if !is_gone() => {
                warn!(key, %error, "a film could not be made smaller; it goes as it is");
            }
            made => return made.map_err(|broken| broken.to_string()),
        }
    }
    pass(store, (key, recipe.args()), |mut cmd| {
        ffmpeg_gate::behind_playback(&mut cmd);
        run_capturing_cancellable(cmd, LONGEST, recipe.footprint, &|| false)
    })
}

fn make_light(
    store: &Store,
    (key, recipe, light): (&str, &Recipe, &Light),
    is_gone: Cancel,
) -> Result<(PathBuf, u64), String> {
    let film = Duration::from_millis(recipe.duration_ms.unwrap_or_default());
    let ended = |took: Result<Duration, Broken>| {
        took.map(|took| light::note(&store.root, light, (film, took)))
            .map_err(|broken| broken.to_string())
    };
    if let Some(pieces) = light::cut(&recipe.input) {
        let work = light::Work {
            film: &recipe.input,
            light,
            pieces: &pieces,
            folder: &shelf::work(&store.root, key),
            need: recipe.footprint,
        };
        let sound = light::Sound::of(recipe);
        let args = recipe.joining_args(sound.as_ref().and_then(light::Sound::input));
        match pass(store, (key, args), |joiner| ended(work.done_by((joiner, sound), is_gone))) {
            Err(error) if !is_gone() => {
                warn!(key, %error, "a film could not be made light in pieces; it is made whole");
            }
            made => return made,
        }
    }
    pass(store, (key, recipe.args()), |cmd| ended(light::run(cmd, recipe.footprint, is_gone)))
}

fn pass(
    store: &Store,
    (key, args): (&str, Vec<OsString>),
    run: impl FnOnce(Command) -> Result<(), String>,
) -> Result<(PathBuf, u64), String> {
    let pass = store.begin_pass(key);
    let out = shelf::written(&store.root, key, pass);
    let mut cmd = Command::new("ffmpeg");
    cmd.arg("-y")
        .args(args)
        .arg("-progress")
        .arg(shelf::work(&store.root, key).join(progress::FILE))
        .args(["-stats_period", "2"])
        .arg(&out);
    let _written = page_cache::release_while_writing(&out);
    run(cmd)?;
    Ok((out, pass))
}
