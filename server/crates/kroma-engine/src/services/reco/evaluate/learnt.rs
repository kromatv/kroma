//! The backtest of the ranking that learns: each title a viewer went on to
//! finish, ranked by what the choices before it had taught, then learnt from
//! in its turn.

use std::collections::HashMap;

use super::super::catalog::{Catalog, Title, Traits};
use super::super::learn::{
    asked_before, shown_before, Choice, Habits, Lesson, Model, Reading, Sight,
};
use super::super::replay::Target;
use super::super::taste::Taste;
use super::contest::{best, name, rounds, HOLDS};
use super::{open, Moment, Replay, Score, Variant, VARIANTS};

const TOLD: usize = 12;

/// The ranking that learns held against the home over the same titles, at each
/// firmness and for the household or for each viewer.
pub struct Contest {
    home: (Variant, Score),
    contenders: Vec<Contender>,
    choices: Vec<Choice>,
    library: usize,
}

struct Contender {
    hold: f64,
    each: bool,
    model: Option<Model>,
    score: Score,
}

impl Contender {
    fn learnt(&self, choices: &[Choice]) -> Model {
        let model = Model::learn(choices, self.hold);
        if self.each {
            model
        } else {
            model.for_all_alike()
        }
    }

    fn name(&self) -> String {
        name(self.hold, self.each)
    }
}

impl Replay<'_> {
    /// How the ranking that learns would have done over `targets`, oldest
    /// first, no more than the last 600. The first quarter only teaches it, and
    /// it learns anew eight times over the rest. A `false` from `go_on`, asked
    /// after each title, ends the replay there.
    pub fn learnt(&self, targets: &[Target], mut go_on: impl FnMut() -> bool) -> Contest {
        let [home, beside] = [Traits::HOME, Traits::BESIDE]
            .map(|traits| Catalog::build_with(self.library.to_vec(), &traits));
        let mut contest = Contest::over(self.library.len());
        for (target, round) in rounds(targets) {
            let moment = self.moment(target);
            if round.starts {
                contest.relearn();
            }
            if round.judges {
                self.replay(&home, &moment, std::iter::once(&mut contest.home));
            }
            self.choose(&beside, &moment, &mut contest);
            if !go_on() {
                break;
            }
        }
        contest
    }

    fn choose(&self, catalog: &Catalog, moment: &Moment, contest: &mut Contest) {
        let target = moment.target;
        let taste = Taste::read(catalog, &moment.history, target.at);
        let pool = open(catalog, &taste, target.at);
        let readings = self.readings(catalog, moment, (&taste, &pool));
        for judge in &mut contest.contenders {
            if let Some(model) = &judge.model {
                let whose = (target.user_id.as_str(), moment.salt);
                let ranked = model.rank(whose, (&pool, &readings));
                judge.score.record(&ranked, &target.title);
            }
        }
        if let Some(taken) = pool.iter().position(|title| title.facts.id == target.title) {
            let turn = contest.choices.len();
            let choice = Choice::new(&target.user_id, (&readings, taken), turn);
            contest.choices.push(choice);
        }
    }

    fn readings(
        &self,
        catalog: &Catalog,
        moment: &Moment,
        (taste, pool): (&Taste, &[&Title]),
    ) -> Vec<Reading> {
        let at = moment.target.at;
        let whose = (moment.target.user_id.as_str(), at);
        let sight = Sight {
            taste,
            habits: &Habits::read(catalog, &moment.history, at),
            vectors: &self.near(taste),
            household: &moment.social,
            trending: &HashMap::new(),
            asked: &asked_before(catalog, self.asked, whose),
            shown: &shown_before(self.shown, whose),
            now: at,
        };
        sight.read(pool)
    }
}

impl Contest {
    fn over(library: usize) -> Self {
        Self {
            home: (VARIANTS[0], Score::default()),
            contenders: contenders(),
            choices: Vec::new(),
            library,
        }
    }

    fn relearn(&mut self) {
        let models = HOLDS.into_iter().flat_map(|hold| {
            let model = Model::learn(&self.choices, hold);
            [model.for_all_alike(), model]
        });
        for (contender, model) in self.contenders.iter_mut().zip(models) {
            contender.model = Some(model);
        }
    }

    /// The model that ranked better than the home, learnt from every choice,
    /// and what it is called. `None` when none did for sure: over 30 titles or
    /// more, holding at least as many of them, and placing them higher by twice
    /// what chance would.
    pub fn winner(&self) -> Option<(String, Model)> {
        let scores = self
            .contenders
            .iter()
            .map(|contender| (&contender.score, contender));
        let best = best(&self.home.1, scores)?;
        Some((best.name(), best.learnt(&self.choices)))
    }

    /// The contest as the lines a job logs. Empty when nothing was judged.
    pub fn lines(&self) -> Vec<String> {
        let (_, home) = &self.home;
        if home.replays == 0 {
            return Vec::new();
        }
        let mut lines = vec![
            format!(
                "A ranking that learns, over the last {} of {} titles first watched, each ranked by what the ones before it taught.",
                home.replays,
                self.choices.len()
            ),
            home.line("the home over the same titles", None, self.library),
        ];
        lines.extend(self.contenders.iter().map(|contender| {
            contender
                .score
                .line(&contender.name(), Some(home), self.library)
        }));
        lines.push(lessons(&Model::learn(&self.choices, HOLDS[1]).lessons()));
        lines
    }
}

fn contenders() -> Vec<Contender> {
    HOLDS
        .into_iter()
        .flat_map(|hold| {
            [false, true].map(|each| Contender {
                hold,
                each,
                model: None,
                score: Score::default(),
            })
        })
        .collect()
}

fn lessons(lessons: &[Lesson]) -> String {
    let told: Vec<String> = lessons
        .iter()
        .take(TOLD)
        .map(|lesson| {
            format!(
                "{} {:+.2} ({:+.2})",
                lesson.signal, lesson.learnt, lesson.home
            )
        })
        .collect();
    format!(
        "What it learnt from all of them, the home's own weight in brackets: {}",
        told.join(", ")
    )
}

#[cfg(test)]
mod tests;
