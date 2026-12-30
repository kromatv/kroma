//! How many pieces of a film are made at once: as many as still make this machine
//! go faster, which is tried on the first pieces of the film itself.

use std::sync::{Condvar, Mutex, PoisonError};
use std::time::Duration;

use crate::offline::lock;

const WORTH_ONE_MORE: f64 = 1.04;
/// How many seconds a piece lasts at least to tell how fast they are made. One that
/// opens a film is shorter and often shows next to nothing.
const TELLS: f64 = 20.0;

/// The most pieces ever made at once.
pub(super) const MOST: usize = 4;

/// Hands out the places to make a piece in.
pub(super) struct Tempo {
    state: Mutex<State>,
    changed: Condvar,
}

/// A place taken by whoever makes a piece, until it is dropped.
pub(super) struct Place<'a> {
    tempo: &'a Tempo,
    at_once: usize,
}

struct State {
    taken: usize,
    at_once: usize,
    is_settled: bool,
    best: f64,
    made: Made,
}

/// The pieces made while so many were made at once, in seconds.
#[derive(Default)]
struct Made {
    pieces: usize,
    film: f64,
    took: f64,
}

impl Tempo {
    pub(super) fn new() -> Self {
        Self {
            state: Mutex::new(State::new()),
            changed: Condvar::new(),
        }
    }

    /// Waits for a place.
    pub(super) fn place(&self) -> Place<'_> {
        let waits = |state: &mut State| state.taken >= state.at_once;
        let state = self.changed.wait_while(lock(&self.state), waits);
        let mut state = state.unwrap_or_else(PoisonError::into_inner);
        state.taken += 1;
        Place {
            tempo: self,
            at_once: state.at_once,
        }
    }
}

impl Place<'_> {
    /// Tells that a piece of `film` seconds took `took` to make here.
    pub(super) fn made(&self, film: f64, took: Duration) {
        lock(&self.tempo.state).learn(self.at_once, (film, took.as_secs_f64()));
    }
}

impl Drop for Place<'_> {
    fn drop(&mut self) {
        lock(&self.tempo.state).taken -= 1;
        self.tempo.changed.notify_all();
    }
}

impl State {
    fn new() -> Self {
        Self {
            taken: 0,
            at_once: 1,
            is_settled: false,
            best: 0.0,
            made: Made::default(),
        }
    }

    // Each number is judged once as many pieces were made at it.
    fn learn(&mut self, at_once: usize, (film, took): (f64, f64)) {
        if self.is_settled || at_once != self.at_once || film < TELLS {
            return;
        }
        self.made.pieces += 1;
        self.made.film += film;
        self.made.took += took;
        if self.made.pieces == at_once {
            self.judge();
        }
    }

    fn judge(&mut self) {
        let made = std::mem::take(&mut self.made);
        let speed = self.at_once as f64 * made.film / made.took.max(f64::EPSILON);
        tracing::info!(at_once = self.at_once, speed, "pieces of a light film at once");
        if speed < self.best * WORTH_ONE_MORE {
            self.at_once -= 1;
            self.is_settled = true;
        } else if self.at_once == MOST {
            self.is_settled = true;
        } else {
            self.best = speed;
            self.at_once += 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use std::thread;

    use super::*;

    const PIECE: f64 = 30.0;

    // What is left at once after many pieces, where all those made at once go as fast
    // together as `speeds` says for each number of them.
    fn settled(speeds: [f64; MOST]) -> usize {
        let mut state = State::new();
        for _ in 0..40 {
            let at_once = state.at_once;
            let took = PIECE * at_once as f64 / speeds[at_once - 1];
            state.learn(at_once, (PIECE, took));
        }
        state.at_once
    }

    #[test]
    fn as_many_pieces_are_made_at_once_as_make_the_film_go_faster() {
        assert_eq!(settled([3.6, 5.8, 6.7, 6.9]), 3);
        assert_eq!(settled([3.6, 3.7, 9.0, 9.0]), 1);
        assert_eq!(settled([2.0, 4.0, 6.0, 8.0]), MOST);
    }

    #[test]
    fn a_short_piece_that_opens_a_film_does_not_tell_how_fast_the_others_are() {
        let mut state = State::new();

        state.learn(1, (8.0, 1.0));
        let after_it = state.at_once;
        state.learn(1, (PIECE, 5.0));

        assert_eq!((after_it, state.at_once), (1, 2));
        assert_eq!(state.best, 6.0);
    }

    #[test]
    fn a_piece_begun_beside_fewer_others_is_not_counted() {
        let mut state = State::new();
        state.learn(1, (PIECE, 10.0));

        state.learn(1, (PIECE, 1.0));
        state.learn(1, (PIECE, 1.0));

        assert_eq!((state.at_once, state.made.pieces), (2, 0));
    }

    #[test]
    fn nobody_makes_a_piece_without_a_place() {
        let tempo = Tempo::new();
        let first = tempo.place();
        first.made(PIECE, Duration::from_secs(10));
        let second = tempo.place();

        thread::scope(|threads| {
            let third = threads.spawn(|| drop(tempo.place()));
            thread::sleep(Duration::from_millis(200));
            let waited = !third.is_finished();
            drop(second);
            third.join().unwrap();

            assert!(waited);
        });
        assert_eq!(lock(&tempo.state).taken, 1);
        drop(first);
    }
}
