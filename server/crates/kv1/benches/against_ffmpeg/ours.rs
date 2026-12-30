use std::ops::{ControlFlow, Range};
use std::path::Path;
use std::process::{Command, ExitCode};
use std::time::Instant;

use kv1::subtitles::{Pictures, Script, Vtt};
use kv1::{Captions, Film, Form, Unread, Wanted, Whole};

use super::cost::Cost;
use super::works::WORKS;

/// What the process that does one work is told first.
pub const CHILD: &str = "--child";

pub type Done = Result<usize, Unread>;

/// What the work the table calls `said` takes on `film`.
pub fn cost(said: &str, film: &Path) -> Option<Cost> {
    let done = Command::new(std::env::current_exe().ok()?)
        .args([CHILD, said])
        .arg(film)
        .output()
        .ok()?;
    Cost::parsed(&String::from_utf8(done.stdout).ok()?)
}

pub fn work(said: &str, film: &Path) -> ExitCode {
    let began = Instant::now();
    let work = WORKS.iter().find(|work| work.said == said);
    match work.map(|work| (work.ours)(film)) {
        Some(Ok(bytes)) if bytes > 0 => {
            println!(
                "{}",
                Cost::of_this_process(began.elapsed().as_secs_f64()).line()
            );
            ExitCode::SUCCESS
        }
        other => {
            eprintln!("{said} on {}: {other:?}", film.display());
            ExitCode::FAILURE
        }
    }
}

pub fn first(film: &Path) -> Done {
    pieces(film, Wanted::Kept, |_| 0..1)
}

pub fn middle(film: &Path) -> Done {
    pieces(film, Wanted::Kept, |count| count / 2..count / 2 + 1)
}

pub fn kept(film: &Path) -> Done {
    pieces(film, Wanted::Kept, |count| 0..count)
}

pub fn converted(film: &Path) -> Done {
    pieces(film, Form::Stereo.into(), |count| 0..count)
}

fn pieces(film: &Path, wanted: Wanted, which: impl Fn(usize) -> Range<usize>) -> Done {
    let showing = Film::open(film, &[(0, wanted)])?.from(0.0)?;
    let mut bytes = showing.init().len();
    for index in which(showing.len()) {
        bytes += showing.piece(index)?.map_or(0, |piece| piece.len());
    }
    Ok(bytes)
}

pub fn loudness(film: &Path) -> Done {
    let loudness = Film::open(film, &[(0, Form::Stereo.into())])?.loudness(|| true)?;
    Ok(usize::from(loudness.is_some()))
}

pub fn file(film: &Path) -> Done {
    let whole = Whole::new(Film::open(film, &[(0, Wanted::Kept)])?, Vec::new(), &[]);
    let (mut parts, _) = whole.from(0)?;
    let mut bytes = 0;
    while let Some(part) = parts.read()? {
        bytes += part.made().len();
    }
    Ok(bytes + whole.end()?.len())
}

pub fn line(film: &Path) -> Done {
    vtt(film, &[0])
}

pub fn lines(film: &Path) -> Done {
    vtt(film, &[0, 1])
}

fn vtt(film: &Path, tracks: &[usize]) -> Done {
    let captions = Captions::open(film)?;
    let script =
        |track: &usize| Script::of(captions.codecs().nth(*track)?, captions.config(*track));
    let mut read: Vec<(Script, Vtt)> = tracks
        .iter()
        .filter_map(script)
        .map(|script| (script, Vtt::default()))
        .collect();
    captions.read(tracks, 0..i64::MAX, |caption| {
        if let Some((script, vtt)) = read.get_mut(caption.track) {
            vtt.add((caption.from, caption.until), script.said(&caption.bytes));
        }
        ControlFlow::Continue(())
    })?;
    Ok(read
        .into_iter()
        .filter_map(|(_, vtt)| vtt.finish())
        .map(|vtt| vtt.len())
        .sum())
}

pub fn minute(film: &Path) -> Done {
    drawn(film, 0..60_000)
}

pub fn pictures(film: &Path) -> Done {
    drawn(film, 0..i64::MAX)
}

fn drawn(film: &Path, span: Range<i64>) -> Done {
    const TRACK: usize = 2;
    let captions = Captions::open(film)?;
    let codec = captions.codecs().nth(TRACK).unwrap_or_default();
    let Some(mut pictures) = Pictures::of(codec, captions.config(TRACK)) else {
        return Ok(0);
    };
    let mut bytes = 0;
    captions.read(&[TRACK], span, |caption| {
        let drawn = pictures.read(&caption.bytes);
        bytes += drawn
            .iter()
            .flat_map(|drawn| &drawn.pictures)
            .map(|picture| picture.png().len())
            .sum::<usize>();
        ControlFlow::Continue(())
    })?;
    Ok(bytes)
}
