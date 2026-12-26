//! The backtest of the ranking that learns: each title a viewer went on to
//! finish, ranked by what the choices before it had taught, then learnt from
//! in its turn.

use super::super::catalog::{Catalog, Title, Traits};
use super::super::learn::{
    asked_before, shown_before, Choice, Habits, Lesson, Model, Reading, Sight,
};
use super::super::replay::Target;
use super::super::taste::Taste;
use super::{open, Moment, Replay, Score, Variant};

const HOLDS: [f64; 3] = [8.0, 32.0, 128.0];
const TAUGHT_FIRST: usize = 4;
const LESSONS: usize = 8;
const TOLD: usize = 12;

struct Contender {
    name: String,
    model: Option<Model>,
    score: Score,
}

impl Replay<'_> {
    /// How the ranking that learns would have done over `targets`, oldest
    /// first, as the lines a job logs. The first quarter only teaches it, and
    /// it learns anew eight times over the rest. A `false` from `go_on`, asked
    /// after each title, ends the replay there.
    pub fn learnt(&self, targets: &[Target], mut go_on: impl FnMut() -> bool) -> Vec<String> {
        let first = targets.len().div_ceil(TAUGHT_FIRST);
        let every = (targets.len() - first).div_ceil(LESSONS).max(1);
        let catalogs = [Traits::HOME, Traits::BESIDE]
            .map(|traits| Catalog::build_with(self.library.to_vec(), &traits));
        let mut home = (super::VARIANTS[0], Score::default());
        let mut contenders = contenders();
        let mut choices: Vec<Choice> = Vec::new();
        for (turn, target) in targets.iter().enumerate() {
            let moment = self.moment(target);
            let judged = turn >= first;
            if judged && (turn - first).is_multiple_of(every) {
                relearn(&mut contenders, &choices);
            }
            if judged {
                self.replay(&catalogs[0], &moment, std::iter::once(&mut home));
            }
            let judges = if judged { &mut contenders[..] } else { &mut [] };
            choices.extend(self.choose(&catalogs[1], &moment, (turn, judges)));
            if !go_on() {
                break;
            }
        }
        self.told(&home, &contenders, &choices)
    }

    fn choose(
        &self,
        catalog: &Catalog,
        moment: &Moment,
        (turn, judges): (usize, &mut [Contender]),
    ) -> Option<Choice> {
        let target = moment.target;
        let taste = Taste::read(catalog, &moment.history, target.at);
        let pool = open(catalog, &taste, target.at);
        let readings = self.readings(catalog, moment, (&taste, &pool));
        for judge in judges {
            if let Some(model) = &judge.model {
                let ranked = model.rank(&target.user_id, (&pool, &readings));
                judge.score.record(&ranked, &target.title);
            }
        }
        let taken = pool
            .iter()
            .position(|title| title.facts.id == target.title)?;
        Some(Choice::new(&target.user_id, (&readings, taken), turn))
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
            asked: &asked_before(catalog, self.asked, whose),
            shown: &shown_before(self.shown, whose),
            now: at,
        };
        sight.read(pool)
    }

    fn told(
        &self,
        (_, home): &(Variant, Score),
        contenders: &[Contender],
        choices: &[Choice],
    ) -> Vec<String> {
        if home.replays == 0 {
            return Vec::new();
        }
        let library = self.library.len();
        let mut lines = vec![
            format!(
                "A ranking that learns, over the last {} of {} titles first watched, each ranked by what the ones before it taught.",
                home.replays,
                choices.len()
            ),
            home.line("the home over the same titles", None, library),
        ];
        lines.extend(
            contenders
                .iter()
                .map(|c| c.score.line(&c.name, Some(home), library)),
        );
        lines.push(lessons(&Model::learn(choices, HOLDS[1]).lessons()));
        lines
    }
}

fn contenders() -> Vec<Contender> {
    HOLDS
        .into_iter()
        .flat_map(|hold| {
            ["for the household", "for each viewer"].map(|whom| Contender {
                name: format!("learnt {whom}, held as firmly as {hold} choices"),
                model: None,
                score: Score::default(),
            })
        })
        .collect()
}

fn relearn(contenders: &mut [Contender], choices: &[Choice]) {
    let models = HOLDS.into_iter().flat_map(|hold| {
        let model = Model::learn(choices, hold);
        [model.for_all_alike(), model]
    });
    for (contender, model) in contenders.iter_mut().zip(models) {
        contender.model = Some(model);
    }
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
