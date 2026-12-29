//! What could ride along with a plan: the declared optional dependencies, and the
//! modules that answer a point nothing else does.

use std::collections::HashSet;

use serde_json::{json, Value};

use super::rows::{optional_row, Reason};
use super::{Planned, Planner};
use crate::catalog::{self, CatalogModule};

type Answer = (String, Option<String>);

struct Need<'n> {
    point: &'n str,
    instance: Option<&'n str>,
    for_name: &'n str,
}

impl Need<'_> {
    // A need naming no instance takes any contributor; one that names an
    // instance is answered only by that instance.
    fn answered_by(&self, answers: &[Answer]) -> bool {
        answers.iter().any(|(point, id)| {
            point == self.point && self.instance.is_none_or(|want| id.as_deref() == Some(want))
        })
    }

    fn missing(&self) -> Value {
        json!({ "point": self.point, "id": self.instance, "for": self.for_name })
    }
}

fn needs_of<'n>(planned: &Planned<'n>) -> impl Iterator<Item = Need<'n>> {
    let entry = planned.entry;
    entry.consumes.iter().map(|(point, instance)| Need {
        point,
        instance: instance.as_deref(),
        for_name: &entry.name,
    })
}

#[derive(Default)]
struct Offered {
    seen: HashSet<String>,
    rows: Vec<Value>,
}

impl Offered {
    fn push(&mut self, entry: &CatalogModule, why: Reason<'_>) {
        if self.seen.insert(entry.id.clone()) {
            self.rows.push(optional_row(entry, why));
        }
    }

    // HashMap iteration order would otherwise reshuffle the dialog per call.
    fn sorted(mut self) -> Vec<Value> {
        self.rows
            .sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
        self.rows
    }
}

impl<'a> Planner<'a> {
    /// The install dialog's opt-in rows: declared `optionalDependencies` targets,
    /// plus, for every point a planned module `consumes` that nothing installed
    /// or planned answers, the catalog's compatible contributors. The second list
    /// is the needs no available module can satisfy.
    pub(super) fn optional(&self) -> (Vec<Value>, Vec<Value>) {
        let mut offered = Offered::default();
        for planned in &self.plan {
            self.offer_declared(planned.entry, &mut offered);
        }
        let answers = self.answered_after_plan();
        let mut missing = Vec::new();
        for need in self.plan.iter().flat_map(needs_of) {
            if need.answered_by(&answers) {
                continue;
            }
            let candidates = self.contributors(&need);
            if candidates.is_empty() {
                missing.push(need.missing());
            }
            offer_answers(&need, &candidates, &mut offered);
        }
        (offered.sorted(), missing)
    }

    fn offerable(&self, id: &str) -> Option<&'a CatalogModule> {
        if self.planned.contains(id) || self.present.contains_key(id) {
            return None;
        }
        let entry = *self.by_id.get(id)?;
        catalog::compat_verdict(entry).is_ok().then_some(entry)
    }

    fn offer_declared(&self, entry: &CatalogModule, offered: &mut Offered) {
        let why = Reason {
            point: None,
            for_name: &entry.name,
            suggested: false,
        };
        let declared = entry.optional_dependencies.iter();
        for extra in declared.filter_map(|(id, _)| self.offerable(id)) {
            offered.push(extra, why);
        }
    }

    // What the server will answer once this plan lands: what is present plus
    // everything the planned modules declare.
    fn answered_after_plan(&self) -> Vec<Answer> {
        let planned = self.plan.iter().flat_map(|p| &p.entry.contributes);
        self.present_answers
            .iter()
            .chain(planned)
            .cloned()
            .collect()
    }

    fn contributors(&self, need: &Need<'_>) -> Vec<&'a CatalogModule> {
        self.by_id
            .values()
            .filter(|entry| need.answered_by(&entry.contributes))
            .filter_map(|entry| self.offerable(&entry.id))
            .collect()
    }
}

// A lone candidate arrives pre-checked in the dialog: it is the only way to
// answer the need.
fn offer_answers(need: &Need<'_>, candidates: &[&CatalogModule], offered: &mut Offered) {
    let why = Reason {
        point: Some(need.point),
        for_name: need.for_name,
        suggested: candidates.len() == 1,
    };
    for entry in candidates {
        offered.push(entry, why);
    }
}

#[cfg(test)]
mod tests;
