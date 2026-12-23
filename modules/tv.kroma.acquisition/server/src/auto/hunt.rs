use std::collections::HashSet;

use anyhow::Result;
use kroma::db::{self, WantedRow};
use kroma::host::HostStorage;
use kroma_scene::Verdict;

use super::{grab_candidate, AutoSummary, Grab, Pass};
use crate::rules::blocklist::{self, Blocked};
use crate::search::best::{best_release, in_flight, Accept, Aim, Outcome};
use crate::search::standing::{Standing, TitleKey};
use crate::search::{CachedRelease, SearchTarget};

/// The rows a title wants, and the open request they answer to.
pub(crate) struct Ledger {
    pub(crate) rows: Vec<WantedRow>,
    request_id: Option<String>,
}

impl Ledger {
    pub(crate) fn read<S: HostStorage>(state: &S, (kind, tmdb_id): TitleKey) -> Result<Self> {
        let conn = state.db().get()?;
        Ok(Self {
            rows: db::wanted_for_title(&conn, kind, tmdb_id)?,
            request_id: db::find_open_request(&conn, kind, tmdb_id)?.map(|request| request.id),
        })
    }

    pub(crate) fn name(&self) -> Option<(String, Option<u32>)> {
        self.rows.first().map(|row| (row.title.clone(), row.year))
    }
}

/// One title a pass searches target by target, remembering the rows a
/// download already answers for so no later target asks for them again.
pub(crate) struct Hunt<'a, S: HostStorage> {
    pub(crate) pass: &'a Pass<'a, S>,
    pub(crate) ledger: Ledger,
    pub(crate) covered: HashSet<String>,
    name: Option<(String, Option<u32>)>,
    standing: Standing<'a>,
    blocked: Vec<Blocked>,
}

impl<'a, S: HostStorage> Hunt<'a, S> {
    pub(crate) fn start(
        pass: &'a Pass<'a, S>,
        ledger: Ledger,
        standing: Standing<'a>,
    ) -> Result<Self> {
        let (kind, tmdb_id) = standing.title;
        Ok(Self {
            blocked: blocklist::for_title(pass.state.store(), kind, tmdb_id)?,
            covered: in_flight(&ledger.rows),
            name: ledger.name(),
            pass,
            ledger,
            standing,
        })
    }

    pub(crate) fn named(mut self, title: &str, year: Option<u32>) -> Self {
        self.name = Some((title.to_string(), year));
        self
    }

    pub(crate) fn title(&self) -> &str {
        self.name.as_ref().map_or("", |(title, _)| title)
    }

    /// The best release every indexer offers for `target`, of a verdict `wants` takes.
    pub(crate) fn search(
        &self,
        target: &SearchTarget,
        wants: fn(Verdict) -> bool,
        summary: &mut AutoSummary,
    ) -> Outcome {
        summary.targets += 1;
        (self.pass.searching)();
        let judge = self.standing.judge();
        let aim = Aim {
            target,
            judge: &judge,
            tmdb_id: self.standing.title.1,
            files: &self.standing.files,
            blocked: &self.blocked,
            accept: Accept::unless_covered(wants, &self.ledger.rows, &self.covered),
            held: self.pass.held,
        };
        best_release(
            self.pass.state,
            self.pass.indexers,
            &aim,
            &mut summary.errors,
        )
    }

    /// Grabs `candidate` for `rows`, which are covered from then on.
    pub(crate) fn grab(&mut self, candidate: &CachedRelease, rows: Vec<String>) -> Result<()> {
        let grab = Grab {
            title: self.name.clone(),
            request_id: self.ledger.request_id.clone(),
            rows,
        };
        grab_candidate(self.pass.state, candidate, &grab)?;
        self.covered.extend(grab.rows);
        Ok(())
    }
}

pub(crate) fn target_label(target: &SearchTarget) -> String {
    match (
        target.season,
        target.episodes.as_ref().and_then(|e| e.first()),
    ) {
        (Some(s), _) if target.kind == "season" => format!("S{s:02} pack"),
        (Some(s), Some(e)) => format!("S{s:02}E{e:02}"),
        _ => "the movie".to_string(),
    }
}
