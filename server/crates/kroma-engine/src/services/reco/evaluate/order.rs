//! The backtest of the order of the rows: the home each title was finished
//! from, laid anew as it stood that day, and how high the row that held the
//! title comes, in the order written by hand and in the one learnt from the
//! homes before it.

use super::super::catalog::{Catalog, Traits};
use super::super::order::{Found, RowOrder};
use super::super::replay::Target;
use super::super::taste::Taste;
use super::super::Viewer;
use super::contest::{best, name, rounds, HOLDS};
use super::{Moment, Replay, Score};
use crate::services::sections;
use crate::state::SharedState;

const HIGH: usize = 3;

/// The learnt order of the rows held against the one written by hand, over the
/// same homes, at each firmness and for the household or for each viewer.
pub struct OrderContest {
    by_hand: Score,
    contenders: Vec<Contender>,
    found: Vec<Found>,
}

struct Contender {
    hold: f64,
    each: bool,
    order: RowOrder,
    score: Score,
}

impl Replay<'_> {
    /// How the learnt order would have done over the home behind each of
    /// `targets`, oldest first, judged and taught like [`Replay::learnt`].
    pub fn ordered(
        &self,
        state: &SharedState,
        targets: &[Target],
        mut go_on: impl FnMut() -> bool,
    ) -> OrderContest {
        let catalog = Catalog::build_with(self.library.to_vec(), &Traits::HOME);
        let mut contest = OrderContest::new();
        for (target, round) in rounds(targets) {
            let moment = self.moment(target);
            let viewer = self.viewer(&catalog, &moment);
            let rows = sections::past_home(state, &catalog, &viewer);
            if round.starts {
                contest.relearn();
            }
            contest.found.push(Found::of(rows, target));
            if round.judges {
                contest.judge(moment.salt);
            }
            if !go_on() {
                break;
            }
        }
        contest
    }

    fn viewer(&self, catalog: &Catalog, moment: &Moment) -> Viewer {
        let taste = Taste::read(catalog, &moment.history, moment.target.at);
        Viewer {
            user_id: moment.target.user_id.clone(),
            vectors: self.near(&taste),
            taste,
            history: moment.history.clone(),
            social: moment.social.clone(),
            kin: moment.social.clone(),
            trending: Default::default(),
            learnt: None,
            household: 1,
            world: Vec::new(),
            salt: moment.salt,
            now: moment.target.at,
        }
    }
}

impl Found {
    fn of(rows: Vec<(String, Vec<String>)>, target: &Target) -> Self {
        let held = |titles: Vec<String>| titles.contains(&target.title);
        Self {
            viewer: target.user_id.clone(),
            rows: rows
                .into_iter()
                .map(|(kind, titles)| (kind, held(titles)))
                .collect(),
        }
    }
}

impl OrderContest {
    fn new() -> Self {
        let contenders = HOLDS.into_iter().flat_map(|hold| {
            [false, true].map(|each| Contender {
                hold,
                each,
                order: RowOrder::default(),
                score: Score::default(),
            })
        });
        Self {
            by_hand: Score::default(),
            contenders: contenders.collect(),
            found: Vec::new(),
        }
    }

    fn relearn(&mut self) {
        for contender in &mut self.contenders {
            contender.order = contender.learnt(&self.found);
        }
    }

    fn judge(&mut self, salt: u64) {
        let Some(found) = self.found.last() else {
            return;
        };
        let Some(place) = found.rows.iter().position(|(_, held)| *held) else {
            return;
        };
        self.by_hand.stood(place, HIGH);
        for contender in &mut self.contenders {
            let rows: Vec<&(String, bool)> = found.rows.iter().collect();
            let laid = contender
                .order
                .arrange((&found.viewer, salt), rows, |row| &row.0);
            if let Some(place) = laid.iter().position(|(_, held)| *held) {
                contender.score.stood(place, HIGH);
            }
        }
    }

    /// The order that did better than the one written by hand, learnt from
    /// every home, and what it is called. `None` when none did for sure, as
    /// for [`super::Contest::winner`].
    pub fn winner(&self) -> Option<(String, RowOrder)> {
        let scores = self
            .contenders
            .iter()
            .map(|contender| (&contender.score, contender));
        let best = best(&self.by_hand, scores)?;
        Some((name(best.hold, best.each), best.learnt(&self.found)))
    }

    /// The contest as the lines a job logs. Empty when nothing was judged.
    pub fn lines(&self) -> Vec<String> {
        if self.by_hand.replays == 0 {
            return Vec::new();
        }
        let mut lines = vec![format!(
            "The rows of the home, over the {} of {} homes with the title finished next at the head of one: in the order written by hand, {}.",
            self.by_hand.replays,
            self.found.len(),
            self.by_hand.heights()
        )];
        lines.extend(self.contenders.iter().map(|contender| {
            let (higher, lower) = contender.score.moved(&self.by_hand);
            let whom = name(contender.hold, contender.each);
            format!(
                "Rows {whom}: {}, {higher} higher and {lower} lower.",
                contender.score.heights()
            )
        }));
        lines.push(RowOrder::learn(&self.found, HOLDS[1]).line());
        lines
    }
}

impl Contender {
    fn learnt(&self, found: &[Found]) -> RowOrder {
        let order = RowOrder::learn(found, self.hold);
        if self.each {
            order
        } else {
            order.for_all_alike()
        }
    }
}

impl Score {
    fn stood(&mut self, place: usize, high: usize) {
        self.replays += 1;
        self.places.push(place);
        self.hits += usize::from(place < high);
        self.reciprocal += 1.0 / (place + 1) as f64;
    }

    fn heights(&self) -> String {
        let mean =
            self.places.iter().map(|place| place + 1).sum::<usize>() as f64 / self.replays as f64;
        format!(
            "that row stood at place {mean:.1} and among the first {HIGH} for {:.1}% of them",
            100.0 * self.hit_rate()
        )
    }
}

#[cfg(test)]
mod tests;
