//! How much time there is to make what is left of a film.

use kv1::Effort;

use super::rest::Rest;
use super::{Now, Pace, Seen};

/// How much of the time a film is made in is taken whatever the connection carries, for it to
/// be a small one.
const AT_LEAST: f64 = 0.5;
/// The film is made in so much of the time the phone needs to take it, for the phone to
/// find more of it at any time.
const AHEAD: f64 = 0.85;
/// How many megabits a unit of work saves at least, however much time there is.
const WORTH_IT: f64 = 0.01;
const ROUNDS: usize = 16;

impl Pace {
    /// What a unit of work has to save at least, in megabits, for the film to be made by the
    /// time the phone can have it.
    pub(super) fn price(&self, now: &Now) -> f64 {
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

    /// How much time there is for the rest of the film: no end of it until it is known how
    /// fast the phone takes it.
    pub(super) fn due(&self, rest: &Rest, now: &Now) -> f64 {
        now.flow.map_or(self.within_share(1.0, now), |flow| {
            let beside = self.film * self.beside.each();
            let to_carry = self.coming + rest.megabits + beside - flow.sent;
            self.at_least(now).max(AHEAD * to_carry / flow.each_second)
        })
    }

    fn at_least(&self, now: &Now) -> f64 {
        self.within_share(AT_LEAST, now)
    }

    fn within_share(&self, share: f64, now: &Now) -> f64 {
        (self.within * share - now.after.as_secs_f64()).max(0.0)
    }

    /// Whether the phone has enough to take until `part` is made with that effort. It waits
    /// all the same where it could take the film faster than that is made a small one.
    pub(super) fn is_soon_enough(&self, (part, effort): (&Seen, Effort), price: f64, now: &Now) -> bool {
        let time = part.work(effort) * self.smaller.each();
        let before = self.film - self.left() - part.seconds;
        now.flow.is_none_or(|flow| {
            let ahead = self.coming + before * self.beside.each() - flow.sent;
            let waits_for_all = self.due(&self.rest(price, now), now) <= self.at_least(now);
            waits_for_all || time * flow.each_second <= ahead
        })
    }
}
