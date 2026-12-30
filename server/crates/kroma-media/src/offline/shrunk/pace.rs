//! Which parts of a film are made smaller, and with how much effort, for a phone to have
//! all of it as soon as it can. The film is made for as long as the connection of the
//! phone needs to carry it: a slow one gets it small, and a fast one does not wait. Where
//! there is no time for each part, those come first that save the most for their work.

use std::time::Duration;

use kv1::Effort;

use crate::offline::light::Flow;

const FILM_PER_SECOND: f64 = 25.0;
/// How many seconds the shortest film is given, and the longest.
const WITHIN: [f64; 2] = [30.0, 270.0];
/// How much of that time is taken whatever the connection carries, for the film to be a
/// small one.
const AT_LEAST: f64 = 0.5;
/// So many megabits go as they are at first, which shows at once how fast the phone takes
/// them, and at most such a share of the film.
const AT_FIRST: f64 = 1024.0;
const FIRST_SHARE: f64 = 0.04;
/// The film is made in so much of the time the phone needs to take it, for the phone to
/// find more of it at any time.
const AHEAD: f64 = 0.85;
/// The first part and then one in so many is made with more effort, to know what that saves
/// of this film.
const TRIED: usize = 16;
/// How many megabits a unit of work saves at least, however much time there is.
const WORTH_IT: f64 = 0.01;
const ROUNDS: usize = 16;

/// The time a film is made in, and what was found of it so far. Times are in
/// seconds.
pub(super) struct Pace {
    film: f64,
    within: f64,
    hands: f64,
    seen: Vec<Seen>,
    taken: usize,
    /// The megabits of the parts seen so far, once they are made.
    coming: f64,
    less: Saved,
    more: Saved,
    smaller: Took,
    other: Took,
    beside: Took,
}

/// A part of the film, and what its pictures weigh.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Seen {
    pub(super) seconds: f64,
    pub(super) megabits: f64,
}

/// A part that was made, with what effort, and what it and its pictures weigh then.
pub(super) struct Weighed {
    pub(super) part: Seen,
    pub(super) effort: Option<Effort>,
    pub(super) pictures: f64,
    pub(super) megabits: f64,
}

/// What so much of something took.
#[derive(Default)]
struct Took {
    of: f64,
    took: f64,
}

/// The megabits an effort saved, and of how many.
#[derive(Default)]
struct Saved {
    megabits: f64,
    of: f64,
}

/// What is left of the film: the time it takes, and what it weighs then.
#[derive(Default)]
struct Rest {
    time: f64,
    megabits: f64,
}

/// What the efforts save, from 0 to 1.
#[derive(Clone, Copy)]
struct Saves {
    less: f64,
    more: f64,
}

pub(super) fn megabits(bytes: usize) -> f64 {
    bytes as f64 * 8e-6
}

impl Seen {
    pub(super) fn of((seconds, bytes): (f64, usize)) -> Self {
        Self { seconds, megabits: megabits(bytes) }
    }

    /// Whether there is any film in it.
    pub(super) fn is_film(&self) -> bool {
        self.seconds > 0.0
    }

    // A second of film in 1080p takes as much whatever it weighs, and then more for each
    // megabit of it.
    fn work(&self, effort: Effort) -> f64 {
        match effort {
            Effort::Less => 7.0 * self.seconds + self.megabits,
            Effort::More => 10.0 * self.seconds + 1.05 * self.megabits,
        }
    }
}

impl Took {
    fn add(&mut self, of: f64, took: f64) {
        self.of += of;
        self.took += took;
    }

    fn each(&self) -> f64 {
        self.took / self.of.max(f64::EPSILON)
    }
}

impl Saved {
    // Taken from most films until enough of this one is known.
    fn share(&self, usual: f64) -> f64 {
        const TELLS: f64 = 100.0;
        (self.megabits + usual * TELLS) / (self.of + TELLS)
    }
}

impl Saves {
    fn of(self, effort: Option<Effort>) -> f64 {
        match effort {
            Some(Effort::Less) => self.less,
            Some(Effort::More) => self.more,
            None => 0.0,
        }
    }

    // The effort worth the most where a unit of work has to save `price` megabits.
    fn best(self, part: &Seen, price: f64) -> Option<Effort> {
        let gain = |effort| self.of(Some(effort)) * part.megabits - price * part.work(effort);
        let [less, more] = [Effort::Less, Effort::More].map(gain);
        let effort = if more > less { Effort::More } else { Effort::Less };
        (less.max(more) > 0.0).then_some(effort)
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
            taken: 0,
            coming: 0.0,
            less: Saved::default(),
            more: Saved::default(),
            smaller: Took::default(),
            other: Took::default(),
            beside: Took::default(),
        }
    }

    /// The time the film is made in where the connection asks for nothing else.
    pub(super) fn within(&self) -> Duration {
        Duration::from_secs_f64(self.within)
    }

    /// With how much effort `part`, the next one of the film, is made smaller, so long after
    /// the first was begun and with a phone that takes the film like that. `None` where it
    /// stays as it is.
    pub(super) fn takes(&mut self, part: Seen, now: (Duration, Option<Flow>)) -> Option<Effort> {
        let is_first = self.is_first();
        self.seen.push(part);
        let saves = self.saves();
        let best = || saves.best(&part, self.price(now));
        let effort = if is_first { None } else { best() };
        let effort = effort.map(|effort| self.tried(effort));
        self.coming += part.megabits * (1.0 - saves.of(effort));
        effort
    }

    /// One part was made in that time.
    pub(super) fn made(&mut self, made: &Weighed, took: Duration) {
        let (part, took) = (&made.part, took.as_secs_f64());
        self.beside.add(part.seconds, made.megabits - made.pictures);
        let Some(effort) = made.effort else {
            return self.other.add(part.seconds, took);
        };
        self.smaller.add(part.work(effort), took);
        let saved = match effort {
            Effort::Less => &mut self.less,
            Effort::More => &mut self.more,
        };
        saved.megabits += part.megabits - made.pictures;
        saved.of += part.megabits;
    }

    fn is_first(&self) -> bool {
        let seconds: f64 = self.seen.iter().map(|part| part.seconds).sum();
        self.coming < AT_FIRST && seconds < self.film * FIRST_SHARE
    }

    fn tried(&mut self, effort: Effort) -> Effort {
        let is_tried = self.taken.is_multiple_of(TRIED);
        self.taken += 1;
        if is_tried { Effort::More } else { effort }
    }

    fn saves(&self) -> Saves {
        let less = self.less.share(0.54);
        Saves { less, more: self.more.share(less + 0.05) }
    }

    // What a unit of work has to save at least, in megabits, for the film to be made by the
    // time the phone can have it.
    fn price(&self, now: (Duration, Option<Flow>)) -> f64 {
        let saves = self.saves();
        let is_in_time = |price: f64| {
            let rest = self.rest(saves, price);
            rest.time <= self.due(&rest, now)
        };
        if is_in_time(WORTH_IT) {
            return WORTH_IT;
        }
        let [mut low, mut high] = [WORTH_IT, 1.0];
        for _ in 0..ROUNDS {
            let price = (low + high) / 2.0;
            *(if is_in_time(price) { &mut high } else { &mut low }) = price;
        }
        high
    }

    // How much time there is for the rest of the film: no end of it until it is known how
    // fast the phone takes it.
    fn due(&self, rest: &Rest, (after, flow): (Duration, Option<Flow>)) -> f64 {
        let left_of = |share: f64| (self.within * share - after.as_secs_f64()).max(0.0);
        flow.map_or(left_of(1.0), |flow| {
            let beside = self.film * self.beside.each();
            let to_carry = self.coming + rest.megabits + beside - flow.sent;
            left_of(AT_LEAST).max(AHEAD * to_carry / flow.each_second)
        })
    }

    // The rest of the film is taken to be like what was seen of it.
    fn rest(&self, saves: Saves, price: f64) -> Rest {
        let mut seconds = 0.0;
        let mut rest = Rest::default();
        for part in &self.seen {
            let effort = saves.best(part, price);
            let alone = part.seconds * self.other.each();
            seconds += part.seconds;
            rest.megabits += part.megabits * (1.0 - saves.of(effort));
            rest.time += effort.map_or(alone, |effort| part.work(effort) * self.smaller.each());
        }
        let times = (self.film - seconds).max(1.0) / seconds.max(f64::EPSILON);
        Rest {
            time: rest.time * times / self.hands,
            megabits: rest.megabits * times,
        }
    }
}

#[cfg(test)]
mod tests;
