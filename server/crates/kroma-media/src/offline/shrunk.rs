//! H.264 and H.265 films made smaller by this process while a phone takes them. Their
//! pictures are not decoded for it, so it takes minutes on a machine whose video
//! chip needs the length of the film. A film that would take too long is made
//! smaller where that saves the most, and stays as it is elsewhere.
//!
//! It gives way to whoever watches: what is made meanwhile stays as it is, no faster than
//! the phone takes it.

mod crew;
mod known;
mod noted;
mod pace;
mod scenes;

use std::fs::File;
use std::path::PathBuf;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use kv1::{Film, Redrawn, Wanted, Whole};
use tracing::info;

use super::recipe::{Recipe, Video};
use super::small::{Offer, SHORTEST, Small, Source};
use super::store::Store;
use super::light::Chip;
use super::{here, shelf};
use crate::ffmpeg_gate;
use crate::ffmpeg_run::{Broken, Cancel};
use crate::hls::{Light, LightCodec};
use crate::{indexes, page_cache};
use crew::Crew;
pub(super) use known::Known;
use noted::Noted;

const MOST_PIXELS: u64 = 1920 * 1088;
const MOST_BYTES_PER_SECOND: u64 = 1_500_000;

/// A download whose pictures are made smaller, and about how many bytes it weighs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Shrunk {
    codec: LightCodec,
    bytes: u64,
    /// How the video chip draws the heaviest scenes, where it does.
    pub(super) beside: Option<Light>,
}

impl Shrunk {
    /// The same for a player that takes two codecs in one track: the video chip draws the
    /// heaviest scenes of `source` in H.264 meanwhile. Nothing changes where this host has
    /// no chip that also reads the film, and for one that is not in H.265 or would lose the
    /// colours of its high dynamic range.
    pub fn mixed(self, source: &Source) -> Self {
        let video = source.video.as_ref().filter(|video| !video.hdr);
        let size = video.and_then(|video| Some((video.width?, video.height?)));
        let size = size.filter(|_| self.codec == LightCodec::Hevc);
        let light = size.and_then(|size| Light::choose(size, |codec| codec == LightCodec::H264.name()));
        let beside = light.filter(|light| light.read_by_the_cpu().is_some());
        Self { beside, ..self }
    }

    /// What tells its file from the other downloads of the film.
    pub(super) fn token(&self) -> &'static str {
        if self.beside.is_some() { "shrunk-beside-light" } else { "shrunk" }
    }

    /// What the picture is in, that of the film.
    pub fn codec(&self) -> LightCodec {
        self.codec
    }

    /// Its picture is ready for a file. Apple's decoders refuse H.265 without the tag.
    pub(super) fn output_args(&self) -> Vec<String> {
        let args: &[&str] = match self.codec {
            LightCodec::H264 => &["-c:v", "copy"],
            LightCodec::Hevc => &["-c:v", "copy", "-tag:v", "hvc1"],
        };
        args.iter().map(|arg| (*arg).to_owned()).collect()
    }

    /// About how many bytes it weighs.
    pub fn weight(&self) -> u64 {
        self.bytes
    }
}

impl Small {
    /// How `source` is made smaller at once by this process, or `None` where it is
    /// not: it is short, large or heavy, or its pictures are not coded as they
    /// have to be.
    pub fn shrunk(&self, source: &Source) -> Option<Shrunk> {
        let video = source.video.as_ref()?;
        let codec = LightCodec::named(&video.codec)?;
        let pixels = u64::from(video.width?) * u64::from(video.height?);
        let bytes = std::fs::metadata(&source.input).ok()?.len();
        let is_heavy = bytes / source.duration.as_secs().max(1) > MOST_BYTES_PER_SECOND;
        let may_be = pixels <= MOST_PIXELS && source.duration >= SHORTEST && !is_heavy;
        let share = Noted::read(&self.0.root).unwrap_or(Noted::FIRST).share;
        (may_be && self.0.shrinkable.knows(&source.input)).then_some(Shrunk {
            codec,
            bytes: (bytes as f64 * share) as u64,
            beside: None,
        })
    }

    /// What `source` made smaller at once would be.
    pub fn offer_shrunk(&self, source: &Source, shrunk: &Shrunk) -> Offer {
        let noted = Noted::read(&self.0.root);
        let takes = noted.map(|noted| source.duration.as_secs_f64() / noted.speed);
        Offer {
            bytes: shrunk.bytes,
            takes: takes.and_then(|takes| Duration::try_from_secs_f64(takes).ok()),
        }
    }
}

/// Makes the film of `recipe` smaller for `key`, for as long as it is not `gone`.
/// Answers the file, and which pass made it.
pub(super) fn make(
    store: &Store,
    (key, recipe): (&str, &Recipe),
    gone: Cancel,
) -> Result<(PathBuf, u64), Broken> {
    let (whole, chip) = opened(recipe, gone)?;
    let _permit = ffmpeg_gate::acquire_awaited(recipe.footprint, gone).ok_or(Broken::Cancelled)?;
    let pass = store.begin_pass(key);
    let out = shelf::written(&store.root, key, pass);
    let _written = page_cache::release_while_writing(&out);
    let folder = shelf::work(&store.root, key);
    let interest = store.interest_in(key);
    let crew = Crew::new(&whole, interest.clone(), gone).beside(chip);
    let made = crew.make(File::create(&out)?, &folder)?;
    let took = made.took.min(crew.within());
    let noted = Noted {
        speed: whole.seconds() / took.as_secs_f64().max(f64::EPSILON),
        share: made.bytes as f64 / std::fs::metadata(&recipe.input)?.len().max(1) as f64,
    };
    if !made.gave_way {
        noted.write(&store.root);
    }
    let [left, drawn] = [made.left, made.drawn].map(|of| of / made.seconds.max(f64::EPSILON));
    let line = interest.and_then(|interest| interest.flow()).map(|flow| flow.each_second);
    info!(key, took = ?made.took, share = noted.share, left, drawn, line, "a film was made smaller");
    Ok((out, pass))
}

// The film, and the chip that draws some of it where it can.
fn opened<'a>(
    recipe: &'a Recipe,
    gone: Cancel<'a>,
) -> Result<(Arc<Whole>, Option<Chip<'a>>), Broken> {
    let failed = |reason: String| Broken::Failed(reason);
    let film = film(recipe).map_err(|unread| failed(unread.to_string()))?;
    let light = if let Video::Shrunk(shrunk) = &recipe.video { shrunk.beside } else { None };
    let chip = light.map(|light| Chip::new((&recipe.input, light), recipe.footprint, gone));
    let from = film.beginnings().next().unwrap_or_default();
    let (first, texts) = thread::scope(|threads| {
        let first = chip.as_ref().map(|chip| threads.spawn(move || chip.begin(from)));
        let texts = here::lines(recipe);
        (first.and_then(|first| first.join().ok()), texts)
    });
    let texts = texts.map_err(failed)?;
    let whole = match first.and_then(Result::ok).and_then(Redrawn::read) {
        Some(first) => Whole::smaller_or_redrawn(film, texts, &first),
        None => Whole::smaller(film, texts),
    };
    let whole = whole.ok_or_else(|| failed("its pictures are not known here".to_owned()))?;
    let chip = chip.filter(|_| whole.takes_redrawn());
    Ok((whole, chip))
}

// A sound nothing here reads goes as the film has it.
fn film(recipe: &Recipe) -> Result<Arc<Film>, kv1::Unread> {
    let mut wanted = recipe.audio.wanted();
    let input = &recipe.input;
    let is_read = |track: &(usize, Wanted)| indexes::open(input, std::slice::from_ref(track)).is_ok();
    indexes::open(input, &wanted).or_else(|_| {
        let unread = wanted.iter_mut().filter(|track| !is_read(track));
        unread.for_each(|track| track.1 = Wanted::Kept);
        indexes::open(input, &wanted)
    })
}
