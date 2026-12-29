//! The subtitles that are pictures, those of a Blu-ray or a DVD, a stretch of
//! the film at a time: each is read where the film lists it as a player comes to
//! it, and nothing is kept on disk.

use std::io;
use std::ops::{ControlFlow, Range};
use std::path::Path;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use kv1::{Caption, Captions};
use kv1::subtitles::{Drawn, Pictures};
use serde::Serialize;

use super::opened::captions;

// How far back a picture is looked for that those after it are drawn with.
const LOOK_BACK: usize = 64;
// The same in a film that does not list them.
const LOOK_BACK_MS: i64 = 15_000;

/// Whether subtitles of a normalised codec are pictures a player is given by
/// [`stretch`], in a film of this container.
pub fn are_drawn(codec: &str, container: &str) -> bool {
    let is_read = matches!(codec, "pgs" | "hdmv_pgs_subtitle" | "dvd_subtitle" | "vobsub");
    is_read && matches!(container, "mkv" | "matroska" | "mks")
}

/// What a track shows during a stretch of the film. It begins with what is on
/// screen when the stretch does.
#[derive(Debug, Default, Serialize)]
pub struct Stretch {
    pub shown: Vec<Shown>,
}

/// What is on screen from one moment to the next one named, or to `until` where
/// that comes sooner, in milliseconds since the film began.
#[derive(Debug, Serialize)]
pub struct Shown {
    pub from: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub until: Option<i64>,
    /// How wide and how high the frame is that the pictures are placed on.
    pub screen: (u16, u16),
    /// Width over height of that frame as it is laid over the film.
    pub ratio: f64,
    /// None where the screen is cleared.
    pub pictures: Vec<Placed>,
}

/// A picture and its place on the frame.
#[derive(Debug, Serialize)]
pub struct Placed {
    pub x: u16,
    pub y: u16,
    pub width: u16,
    pub height: u16,
    /// A PNG file, in base64.
    pub png: String,
}

/// What `track` of the film at `path` shows within `span`, in milliseconds.
/// `None` where it is not a track of pictures this process reads.
pub fn stretch(path: &Path, track: usize, span: Range<i64>) -> io::Result<Option<Stretch>> {
    let Some(captions) = captions(path) else { return Ok(None) };
    let codec = captions.codecs().nth(track).unwrap_or_default();
    let Some(mut pictures) = Pictures::of(codec, captions.config(track)) else {
        return Ok(None);
    };
    let from = begins(&captions, &pictures, (track, span.start))?;
    let told = |(caption, drawn): (Caption, Drawn)| {
        let ratio = captions.ratio(drawn.screen);
        told(caption, &drawn, ratio)
    };
    let mut before = None;
    let mut shown = Vec::new();
    captions.read(&[track], from..span.end, |caption| {
        let Some(drawn) = pictures.read(&caption.bytes) else {
            return ControlFlow::Continue(());
        };
        if caption.from < span.start {
            before = Some((caption, drawn));
        } else {
            shown.extend(before.take().map(told));
            shown.push(told((caption, drawn)));
        }
        ControlFlow::Continue(())
    })?;
    shown.extend(before.map(told));
    Ok(Some(Stretch { shown }))
}

// The last subtitle before `start` that needs none before it.
fn begins(captions: &Captions, pictures: &Pictures, (track, start): (usize, i64)) -> io::Result<i64> {
    let times = captions.times(track);
    if times.is_empty() {
        return Ok(start - LOOK_BACK_MS);
    }
    let before = times.partition_point(|time| *time < start);
    for time in times[..before].iter().rev().take(LOOK_BACK) {
        let mut stands_alone = false;
        captions.read(&[track], *time..time + 1, |caption| {
            stands_alone = pictures.stands_alone(&caption.bytes);
            ControlFlow::Break(())
        })?;
        if stands_alone {
            return Ok(*time);
        }
    }
    Ok(start)
}

fn told(caption: Caption, drawn: &Drawn, ratio: f64) -> Shown {
    let from = caption.from + drawn.after;
    let until = drawn.lasting.map(|lasting| from + lasting);
    let placed = drawn.pictures.iter().map(|picture| Placed {
        x: picture.x,
        y: picture.y,
        width: picture.width,
        height: picture.height,
        png: STANDARD.encode(picture.png()),
    });
    Shown {
        from,
        until: until.or(caption.until),
        screen: drawn.screen,
        ratio,
        pictures: placed.collect(),
    }
}

#[cfg(test)]
mod tests;
