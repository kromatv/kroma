//! Lines read where the film lists them, without going through the film.

use std::io;
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};

use kv1::Captions;
use kv1::subtitles::{Script, Vtt};
use tracing::debug;

use super::make_its_folder;
use super::opened::captions;
use crate::tmp_file::{finalize, unique_tmp};

const WHOLE_FILM: std::ops::Range<i64> = 0..i64::MAX;

type Track = (usize, PathBuf);

struct Written<'a> {
    track: &'a Track,
    script: Script,
    vtt: Vtt,
}

/// Writes the WebVTT of those of `tracks` this process can read where they are.
/// How many landed, and the tracks left for ffmpeg.
pub(super) fn write(
    input: &str,
    tracks: &[Track],
    cancel: &dyn Fn() -> bool,
) -> Result<(usize, Vec<Track>), String> {
    let Some(captions) = captions(Path::new(input)) else {
        return Ok((0, tracks.to_vec()));
    };
    let (mut written, left) = sorted(&captions, tracks);
    match read(&captions, &mut written, cancel) {
        Ok(true) => {}
        Ok(false) => return Err("cancelled".to_owned()),
        Err(error) => {
            debug!(input, %error, "its subtitles are left to ffmpeg");
            return Ok((0, tracks.to_vec()));
        }
    }
    let landed = land_all(written).map_err(|error| error.to_string())?;
    Ok((landed, left))
}

// The tracks this process can read, and the ones it leaves.
fn sorted<'a>(captions: &Captions, tracks: &'a [Track]) -> (Vec<Written<'a>>, Vec<Track>) {
    let codecs: Vec<&str> = captions.codecs().collect();
    let script = |nth: usize| {
        let codec = codecs.get(nth).filter(|_| captions.is_listed(nth))?;
        Script::of(codec, captions.config(nth))
    };
    let mut written = Vec::new();
    let mut left = Vec::new();
    for track in tracks {
        match script(track.0) {
            Some(script) => written.push(Written { track, script, vtt: Vtt::default() }),
            None => left.push(track.clone()),
        }
    }
    (written, left)
}

fn land_all(written: Vec<Written<'_>>) -> io::Result<usize> {
    let mut landed = 0;
    for one in written {
        if let Some(vtt) = one.vtt.finish() {
            land(&vtt, &one.track.1)?;
            landed += 1;
        }
    }
    Ok(landed)
}

// `false` where it was cancelled.
fn read(
    captions: &Captions,
    written: &mut [Written<'_>],
    cancel: &dyn Fn() -> bool,
) -> io::Result<bool> {
    let asked: Vec<usize> = written.iter().map(|one| one.track.0).collect();
    if asked.is_empty() {
        return Ok(true);
    }
    let mut is_cancelled = false;
    captions.read(&asked, WHOLE_FILM, |caption| {
        is_cancelled = cancel();
        if is_cancelled {
            return ControlFlow::Break(());
        }
        for one in written.iter_mut().filter(|one| one.track.0 == caption.track) {
            one.vtt.add((caption.from, caption.until), one.script.said(&caption.bytes));
        }
        ControlFlow::Continue(())
    })?;
    Ok(!is_cancelled)
}

fn land(vtt: &str, out: &Path) -> io::Result<()> {
    make_its_folder(out).map_err(io::Error::other)?;
    let tmp = unique_tmp(out);
    std::fs::write(&tmp, vtt)?;
    if finalize(&tmp, out) {
        return Ok(());
    }
    let _ = std::fs::remove_file(&tmp);
    Err(io::Error::other("the subtitles could not be put in place"))
}
