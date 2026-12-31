//! Which parts of a film are made smaller, and with how much effort, for a phone to have
//! all of it as soon as it can. The film is made for as long as the connection of the
//! phone needs to carry it: a slow one gets it small, and a fast one does not wait. Where
//! there is no time for each part, those come first that save the most for their work.

mod chip;
mod rest;
mod saves;

use std::time::Duration;

use kv1::Effort;

use crate::offline::light::Flow;
use chip::Bar;
pub(super) use chip::Chip;
use rest::Rest;
use saves::{Saved, Saves, Took, Weighs};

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
    bar: Bar,
}

/// What becomes of a part of the film.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Way {
    /// It stays as it is.
    Left,
    Smaller(Effort),
    /// The video chip draws it.
    Drawn,
}

impl Way {
    pub(super) fn effort(self) -> Option<Effort> {
        if let Self::Smaller(effort) = self { Some(effort) } else { None }
    }
}

/// How long after the first part was begun that is, whether someone watches meanwhile, how
/// the phone takes the film, and what the chip does where there is one.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Now {
    pub(super) after: Duration,
    pub(super) is_watched: bool,
    pub(super) flow: Option<Flow>,
    pub(super) chip: Option<Chip>,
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
            bar: Bar::HIGHEST,
        }
    }

    /// The time the film is made in where the connection asks for nothing else.
    pub(super) fn within(&self) -> Duration {
        Duration::from_secs_f64(self.within)
    }

    /// What becomes of `part`, the next one of the film. Nothing where someone watches: the
    /// machine is theirs.
    pub(super) fn takes(&mut self, part: Seen, now: &Now) -> Way {
        let is_first = self.is_first();
        self.seen.push(part);
        if now.is_watched {
            self.coming += part.megabits;
            return Way::Left;
        }
        let saves = self.saves();
        let price = if is_first { f64::INFINITY } else { self.price(now) };
        if let Some(chip) = now.chip.filter(|_| !is_first) {
            self.put_bar(price, now, &chip);
            let gain = chip.gain(&part, saves.weighed(&part, price));
            if self.bar.draws(gain, &chip) {
                self.coming += chip.megabits * part.seconds;
                return Way::Drawn;
            }
        }
        let effort = saves.best(&part, price).map(|effort| self.tried(effort));
        self.coming += part.megabits * (1.0 - saves.of(effort));
        effort.map_or(Way::Left, Way::Smaller)
    }

    // The chip has the time that is left of the film.
    fn put_bar(&mut self, price: f64, now: &Now, chip: &Chip) {
        let saves = self.saves();
        let rest = self.rest(price, now);
        let time = rest.time.max(self.due(&rest, now));
        let gain = |part: &Seen| (chip.gain(part, saves.weighed(part, price)), part.seconds);
        let parts = self.seen.iter().map(gain).collect();
        self.bar.put(parts, (chip.speed * time - chip.waiting) / self.left());
    }

    // How many seconds of the film were not seen yet.
    fn left(&self) -> f64 {
        let seen: f64 = self.seen.iter().map(|part| part.seconds).sum();
        (self.film - seen).max(1.0)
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
    fn price(&self, now: &Now) -> f64 {
        let is_in_time = |price: f64| {
            let rest = self.rest(price, now);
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
    fn due(&self, rest: &Rest, now: &Now) -> f64 {
        let left_of = |share: f64| (self.within * share - now.after.as_secs_f64()).max(0.0);
        now.flow.map_or(left_of(1.0), |flow| {
            let beside = self.film * self.beside.each();
            let to_carry = self.coming + rest.megabits + beside - flow.sent;
            left_of(AT_LEAST).max(AHEAD * to_carry / flow.each_second)
        })
    }

    // The rest of the film is taken to be like what was seen of it.
    fn rest(&self, price: f64, now: &Now) -> Rest {
        let saves = self.saves();
        let mut rest = Rest::default();
        let mut over = Rest::default();
        for part in &self.seen {
            let weighs = saves.weighed(part, price);
            let is_over = now.chip.is_some_and(|chip| self.bar.is_over(chip.gain(part, weighs)));
            let of = if is_over { &mut over } else { &mut rest };
            of.add(&Rest {
                seconds: part.seconds,
                time: self.time_for(part, weighs),
                megabits: weighs.megabits,
            });
        }
        let seconds = rest.seconds + over.seconds;
        if let Some(chip) = now.chip {
            let drawn = self.bar.share_of(over.seconds / seconds);
            rest.add(&over.times(1.0 - drawn));
            rest.add(&Rest::drawn(over.seconds * drawn, (&self.other, &chip)));
        }
        let rest = rest.times(self.left() / seconds.max(f64::EPSILON));
        Rest { time: rest.time / self.hands, ..rest }
    }

    fn time_for(&self, part: &Seen, weighs: Weighs) -> f64 {
        if weighs.work > 0.0 {
            weighs.work * self.smaller.each()
        } else {
            part.seconds * self.other.each()
        }
    }
}

#[cfg(test)]
mod tests;
