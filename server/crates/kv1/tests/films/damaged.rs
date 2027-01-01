//! Films that are not what they should be: refused or read to their end, never a
//! panic.

use std::ops::{ControlFlow, Range};
use std::path::{Path, PathBuf};

use crate::support::{Made, spoken};
use kv1::{Captions, Film, Form, Index, Showing, Wanted, Whole};

// How many films of each kind are damaged, and what the first chance is made of.
// More of them, and others, are read by setting these before the tests are run.
fn asked() -> (u64, u64) {
    let told = |name: &str| std::env::var(name).ok()?.parse().ok();
    (
        told("KV1_DAMAGED").unwrap_or(8),
        told("KV1_CHANCE").unwrap_or(0x9E37_79B9),
    )
}

// The same numbers on every run, so a failure is one that can be met again.
struct Chance(u64);

impl Chance {
    fn within(&mut self, range: &Range<usize>) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        range.start + (self.0 % range.len().max(1) as u64) as usize
    }
}

struct Healthy {
    made: Made,
    bytes: Vec<u8>,
}

fn films() -> [Healthy; 2] {
    ["film.mkv", "film.mp4"].map(|name| {
        let made = spoken(name);
        let bytes = std::fs::read(&made.at).expect("a film");
        Healthy { made, bytes }
    })
}

fn written(film: &Healthy, bytes: &[u8]) -> PathBuf {
    let at = film.made.dir.path().join("damaged");
    std::fs::write(&at, bytes).expect("write it");
    at
}

// All that is ever read of a film, whatever comes of it.
fn read(at: &Path) {
    if let Ok(film) = Film::open(at, &[(0, Wanted::Kept)]) {
        let _ = film.from(1.0).map(|showing| play(&showing, 8));
        let _ = Whole::new(film, Vec::new(), &[]).count(|| true);
    }
    for form in [Form::Stereo, Form::Cinema, Form::Room] {
        if let Ok(film) = Film::open(at, &[(0, form.into())]) {
            let _ = film.from(0.0).map(|showing| play(&showing, 1));
        }
    }
    if let Ok(Some(index)) = Index::of(at, || true) {
        let film = Film::open_by(&index, at, &[(0, Wanted::Kept)]);
        let _ = film.map(|film| film.from(1.0).map(|showing| play(&showing, 2)));
    }
    if let Ok(captions) = Captions::open(at) {
        let _ = captions.read(&[0], 0..i64::MAX, |_| ControlFlow::Continue(()));
    }
}

fn play(showing: &Showing, most: usize) {
    let _ = showing.starts_anywhere();
    for index in 0..showing.len().min(most) {
        let _ = showing.piece(index);
    }
    assert!(showing.lasting().all(f64::is_finite));
}

// Where what a film says of itself is, its index and its first samples.
fn said(film: &Healthy) -> Vec<Range<usize>> {
    let len = film.bytes.len();
    vec![0..len.min(6000), len - len.min(6000)..len]
}

#[test]
fn a_few_bytes_that_changed_stop_nothing() {
    let (times, seed) = asked();
    for film in films() {
        let mut chance = Chance(seed);
        let ranges = said(&film);
        for range in ranges.iter().cycle().take(ranges.len() * times as usize) {
            let mut bytes = film.bytes.clone();
            for _ in 0..3 {
                bytes[chance.within(range)] = chance.within(&(0..256)) as u8;
            }

            read(&written(&film, &bytes));
        }
    }
}

#[test]
fn a_film_cut_anywhere_stops_nothing() {
    let (times, seed) = asked();
    for film in films() {
        let mut chance = Chance(seed);
        for _ in 0..times {
            let cut = chance.within(&(0..film.bytes.len()));

            read(&written(&film, &film.bytes[..cut]));
        }
    }
}
