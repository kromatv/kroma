//! Which parts of a film are made smaller, for all of it to be made in time: where
//! that is not possible for each, those that weigh the most.

use std::time::Duration;

const FILM_PER_SECOND: f64 = 25.0;
/// How many seconds the shortest film is given, and the longest.
const WITHIN: [f64; 2] = [30.0, 270.0];
/// What a second of film in 1080p takes whatever it weighs, as so many megabits of it.
const EACH_SECOND: f64 = 9.0;

/// The time a film is made in, and what was found of it so far. Times are in
/// seconds.
pub(super) struct Pace {
    film: f64,
    within: f64,
    hands: f64,
    seen: Vec<Seen>,
    smaller: Took,
    other: Took,
}

/// A part of the film, and what its pictures weigh.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Seen {
    pub(super) seconds: f64,
    pub(super) megabits: f64,
}

/// What so much work took.
#[derive(Default)]
struct Took {
    work: f64,
    time: f64,
}

impl Seen {
    pub(super) fn of((seconds, bytes): (f64, usize)) -> Self {
        Self {
            seconds,
            megabits: bytes as f64 * 8e-6,
        }
    }

    /// Whether there is any film in it.
    pub(super) fn is_film(&self) -> bool {
        self.seconds > 0.0
    }

    fn rate(&self) -> f64 {
        self.megabits / self.seconds.max(0.001)
    }

    fn work(&self) -> f64 {
        self.seconds * EACH_SECOND + self.megabits
    }
}

impl Took {
    fn add(&mut self, work: f64, time: Duration) {
        self.work += work;
        self.time += time.as_secs_f64();
    }

    fn each(&self) -> f64 {
        self.time / self.work.max(f64::EPSILON)
    }
}

impl Pace {
    /// For a film of so many `seconds`, made by so many `hands` at once.
    pub(super) fn new(seconds: f64, hands: usize) -> Self {
        Self {
            film: seconds,
            within: (seconds / FILM_PER_SECOND).clamp(WITHIN[0], WITHIN[1]),
            hands: hands as f64,
            seen: Vec::new(),
            smaller: Took::default(),
            other: Took::default(),
        }
    }

    /// Whether `part`, the next one of the film, is made smaller, so long after the
    /// first was begun.
    pub(super) fn takes(&mut self, part: Seen, after: Duration) -> bool {
        self.seen.push(part);
        let work = |seen: &Seen| seen.work();
        let all: f64 = self.seen.iter().map(work).sum();
        let heavier = self.seen.iter().filter(|seen| seen.rate() > part.rate());
        let heavier: f64 = heavier.map(work).sum();
        heavier / all.max(f64::EPSILON) < self.share(after.as_secs_f64())
    }

    /// One part was made, smaller or not, in that time.
    pub(super) fn made(&mut self, (part, is_smaller): (Seen, bool), took: Duration) {
        if is_smaller {
            self.smaller.add(part.work(), took);
        } else {
            self.other.add(part.seconds, took);
        }
    }

    // How much of the work left there is time for.
    fn share(&self, after: f64) -> f64 {
        let seconds: f64 = self.seen.iter().map(|seen| seen.seconds).sum();
        let work: f64 = self.seen.iter().map(Seen::work).sum();
        let left = (self.film - seconds).max(1.0);
        let time = (self.within - after).max(0.0) * self.hands - left * self.other.each();
        let needed = left * work / seconds.max(f64::EPSILON) * self.smaller.each();
        if needed > 0.0 { time / needed } else { 1.0 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FILM: f64 = 6000.0;
    const PART: f64 = 6.0;

    fn part(megabits: f64) -> Seen {
        Seen { seconds: PART, megabits }
    }

    /// Goes through a film made by four hands that make `speed` units of work a
    /// second each: how long it took, and which of its parts became smaller.
    fn made(speed: f64, megabits: impl Fn(usize) -> f64) -> (f64, Vec<bool>) {
        const HANDS: usize = 4;
        let mut pace = Pace::new(FILM, HANDS);
        let mut free = [0.0; HANDS];
        let count = (FILM / PART) as usize;
        let taken = (0..count).map(|nth| {
            let part = part(megabits(nth));
            let hand = (0..HANDS).min_by(|a, b| f64::total_cmp(&free[*a], &free[*b])).unwrap();
            let is_smaller = pace.takes(part, Duration::from_secs_f64(free[hand]));
            let took = if is_smaller { part.work() / speed } else { 0.02 };
            pace.made((part, is_smaller), Duration::from_secs_f64(took));
            free[hand] += took;
            is_smaller
        });
        let taken = taken.collect();
        (free.into_iter().fold(0.0, f64::max), taken)
    }

    fn share_of(taken: &[bool]) -> f64 {
        taken.iter().filter(|is_smaller| **is_smaller).count() as f64 / taken.len() as f64
    }

    #[test]
    fn a_fast_machine_makes_every_part_smaller() {
        let (took, taken) = made(120.0, |_| 24.0);

        assert_eq!(share_of(&taken), 1.0);
        assert!(took < 240.0, "{took}");
    }

    #[test]
    fn a_slow_machine_is_done_in_time_all_the_same() {
        for speed in [16.0, 27.0, 45.0] {
            let (took, taken) = made(speed, |nth| 20.0 + (nth * 7 % 11) as f64);

            assert!((200.0..255.0).contains(&took), "{speed}: {took}");
            assert!(share_of(&taken) > speed / 100.0, "{speed}: {}", share_of(&taken));
        }
    }

    #[test]
    fn the_heaviest_parts_are_those_made_smaller() {
        let is_heavy = |nth: usize| nth.is_multiple_of(3);

        let (_, taken) = made(45.0, |nth| if is_heavy(nth) { 60.0 } else { 8.0 });

        let after = taken.iter().enumerate().skip(50);
        let (heavy, others): (Vec<_>, Vec<_>) = after.partition(|(nth, _)| is_heavy(*nth));
        let share = |of: Vec<(usize, &bool)>| share_of(&of.into_iter().map(|(_, is)| *is).collect::<Vec<_>>());
        let (heavy, others) = (share(heavy), share(others));
        assert!(heavy > 0.7 && others < 0.1, "{heavy} and {others}");
    }

    #[test]
    fn a_part_without_film_weighs_nothing() {
        let nothing = Seen::of((0.0, 0));

        assert!(!nothing.is_film());
        assert_eq!(nothing.rate(), 0.0);
        assert_eq!(Seen::of((2.0, 500_000)), Seen { seconds: 2.0, megabits: 4.0 });
    }
}
