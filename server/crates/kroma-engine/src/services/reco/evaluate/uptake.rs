use std::collections::{HashMap, HashSet};

use crate::db::{ForYouShown, ViewingEvent};

const WEEK_DAYS: i64 = 7;
const DAY: i64 = 86_400;

/// What For You or a notification put in front of viewers, each title counted
/// once per viewer from the first day it was shown, and how much of it they
/// went on to play.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Uptake {
    pub shown: usize,
    pub viewers: usize,
    /// The titles first shown more than a week before now.
    pub judged: usize,
    /// Of [`Uptake::judged`], those played within a week of being first shown.
    pub played: usize,
}

impl Uptake {
    /// The uptake of `shown`, judged at `now` (Unix seconds) against `events`.
    pub fn of(shown: &[ForYouShown], events: &[ViewingEvent], now: i64) -> Self {
        let first = first_shown(shown);
        let touched = first_touched(events, &first);
        let judged: Vec<(&(&str, &str), &i64)> = first
            .iter()
            .filter(|(_, day)| (**day + WEEK_DAYS) * DAY <= now)
            .collect();
        let played = judged
            .iter()
            .filter(|(pair, day)| touched.get(*pair).is_some_and(|at| *at < (**day + WEEK_DAYS) * DAY))
            .count();
        let viewers: HashSet<&str> = first.keys().map(|(user, _)| *user).collect();
        Self {
            shown: first.len(),
            viewers: viewers.len(),
            judged: judged.len(),
            played,
        }
    }

    /// The uptake of what `shower` showed, as the line a job logs.
    pub fn line(&self, shower: &str) -> String {
        if self.shown == 0 {
            return format!("{shower} showed nothing yet: the record starts with this version.");
        }
        let judged = if self.judged == 0 {
            "none was first shown more than a week ago yet".to_string()
        } else {
            format!(
                "of the {} first shown more than a week ago, {} ({:.1}%) were played within that week",
                self.judged,
                self.played,
                100.0 * self.played as f64 / self.judged as f64
            )
        };
        format!("{shower} showed {} titles to {} viewers; {judged}.", self.shown, self.viewers)
    }
}

fn first_shown(shown: &[ForYouShown]) -> HashMap<(&str, &str), i64> {
    let mut first: HashMap<(&str, &str), i64> = HashMap::new();
    for row in shown {
        let day = first.entry((&row.user_id, &row.title_id)).or_insert(row.day);
        *day = (*day).min(row.day);
    }
    first
}

fn first_touched<'a>(events: &'a [ViewingEvent], first: &HashMap<(&str, &str), i64>) -> HashMap<(&'a str, &'a str), i64> {
    let mut touched: HashMap<(&str, &str), i64> = HashMap::new();
    for event in events.iter().filter(|e| e.what.is_watching()) {
        let pair = (event.user_id.as_str(), event.title.as_str());
        let Some(day) = first.get(&pair) else {
            continue;
        };
        if event.at >= day * DAY {
            let at = touched.entry(pair).or_insert(event.at);
            *at = (*at).min(event.at);
        }
    }
    touched
}

#[cfg(test)]
mod tests;
