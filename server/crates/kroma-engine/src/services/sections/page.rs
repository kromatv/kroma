//! One viewer's rows put on one page: which rows, in what order, and which
//! titles each keeps once no recommendation may repeat another's.

use std::collections::{HashMap, HashSet};

use crate::model::{Layout, Section};

use super::board::{Board, Draft};
use super::shelves;

mod hydrated;
#[cfg(test)]
mod statement_tests;

use hydrated::{hydrated, on_disk, Row};

const MAX_SECTIONS: usize = 18;

fn plan(board: &Board, show_recent: bool, named: Vec<Draft>) -> Vec<Draft> {
    let mut because = board.because().into_iter();
    let mut genres = board.genres().into_iter();
    let mut people = board.people().into_iter();
    let mut themes = board.themes().into_iter();
    let recent = |row: Option<Draft>| row.filter(|_| show_recent);

    let mut rows: Vec<Option<Draft>> = vec![
        board.hero(),
        board.new_episodes(),
        board.top_picks(),
        because.next(),
        board.trending(),
        genres.next(),
        board.spotlight(),
        recent(board.recent_movies()),
        people.next(),
        themes.next(),
        recent(board.recent_shows()),
        genres.next(),
        board.saved(),
    ];
    rows.extend(named.into_iter().map(Some));
    rows.extend([
        because.next(),
        themes.next(),
        board.acclaimed(),
        genres.next(),
        people.next(),
        board.quick(),
        themes.next(),
        board.again(),
    ]);
    rows.into_iter().flatten().collect()
}

fn named(board: &Board) -> Vec<Draft> {
    [board.authored(), board.curated(), board.contributed()].concat()
}

struct Page<'a, 'b> {
    board: &'a Board<'b>,
    offered: HashSet<String>,
    promised: HashMap<String, usize>,
    row_cap: usize,
}

const ROW_SHARE: usize = 6;
const SHORTEST_ROW: usize = 8;

fn row_cap(open: usize) -> usize {
    (open / ROW_SHARE).clamp(SHORTEST_ROW, super::board::ROW_CAP)
}

impl<'a, 'b> Page<'a, 'b> {
    fn new(board: &'a Board<'b>) -> Self {
        Self {
            board,
            offered: HashSet::new(),
            promised: HashMap::new(),
            row_cap: row_cap(board.ranked.len()),
        }
    }

    fn title_key(&self, id: &str) -> String {
        self.board
            .catalog
            .get(id)
            .and_then(|title| Some(format!("{}:{}", title.facts.show, title.facts.tmdb_id?)))
            .unwrap_or_else(|| id.to_string())
    }

    fn promise(&mut self, drafts: &[Draft]) {
        let mut claims: Vec<(usize, &Draft)> = drafts
            .iter()
            .enumerate()
            .filter(|(_, draft)| draft.claim.is_some() && !draft.factual())
            .collect();
        claims.sort_by_key(|(slot, draft)| (draft.claim, draft.ids.len(), *slot));
        for (slot, draft) in claims {
            let mut held: Vec<String> = Vec::with_capacity(draft.min);
            for id in draft.ids.iter().rev() {
                if held.len() == draft.min {
                    break;
                }
                let key = self.title_key(id);
                let free = !self.promised.contains_key(&key) && !self.offered.contains(&key);
                if free && !held.contains(&key) {
                    held.push(key);
                }
            }
            if held.len() == draft.min {
                self.promised.extend(held.into_iter().map(|key| (key, slot)));
            }
        }
    }

    fn open<'d>(&self, slot: usize, draft: &'d Draft) -> Vec<(&'d str, bool)> {
        let mut in_row: HashSet<String> = HashSet::new();
        draft
            .ids
            .iter()
            .filter_map(|id| {
                let key = self.title_key(id);
                let mine = self.promised.get(&key) == Some(&slot);
                let free = draft.factual()
                    || (!self.offered.contains(&key) && self.promised.get(&key).is_none_or(|_| mine));
                (free && in_row.insert(key)).then_some((id.as_str(), mine))
            })
            .collect()
    }

    fn cap(&self, draft: &Draft) -> usize {
        let rail = matches!(draft.layout, Layout::Rail | Layout::Wide | Layout::Collection) && !draft.factual();
        if rail {
            draft.cap.min(self.row_cap.max(draft.min))
        } else {
            draft.cap
        }
    }

    fn place<'d>(&mut self, slot: usize, draft: &'d Draft) -> Option<Row<'d>> {
        let open = self.open(slot, draft);
        let unpromised = open.iter().filter(|(_, mine)| !mine).count();
        let cap = self.cap(draft);
        let share = match draft.claim {
            Some(_) if !draft.factual() => draft.min.max(unpromised.div_ceil(2)),
            _ => cap,
        };
        let mut taken = 0;
        let kept: Vec<&str> = open
            .into_iter()
            .filter(|(_, mine)| {
                let take = *mine || taken < share;
                taken += usize::from(take && !mine);
                take
            })
            .map(|(id, _)| id)
            .take(cap)
            .collect();
        if kept.len() < draft.min {
            return None;
        }
        if !draft.factual() {
            let keys: Vec<String> = kept.iter().map(|id| self.title_key(id)).collect();
            self.offered.extend(keys);
        }
        Some(Row { draft, kept })
    }

    fn lay<'d>(&mut self, drafts: &'d [Draft]) -> Vec<Row<'d>> {
        let leads = |draft: &Draft| matches!(draft.layout, Layout::Hero | Layout::Spotlight);
        let mut placed: Vec<Option<Row>> = drafts.iter().map(|_| None).collect();
        for first in [true, false] {
            if !first {
                self.promise(drafts);
            }
            for (slot, draft) in drafts.iter().enumerate() {
                if leads(draft) == first {
                    placed[slot] = self.place(slot, draft);
                }
            }
        }
        placed.into_iter().flatten().collect()
    }
}

/// The ordered, de-duplicated page for one viewer. Infallible: a row that
/// fails or comes up thin is simply not there.
#[tracing::instrument(level = "trace", skip_all)]
pub(super) fn compose(board: &Board, show_recent: bool) -> Vec<Section> {
    let drafts = on_disk(board, plan(board, show_recent, named(board)));
    let mut rows = in_order(board, Page::new(board).lay(&drafts));
    rows.truncate(MAX_SECTIONS);
    let mut sections = hydrated(board, rows);
    feature_one(&mut sections);
    sections
}

fn in_order<'d>(board: &Board, rows: Vec<Row<'d>>) -> Vec<Row<'d>> {
    let Some(order) = board.state.home.learnt.get(board.pool).rows else {
        return rows;
    };
    let (mut laid, rest): (Vec<Row>, Vec<Row>) = rows.into_iter().partition(Row::leads);
    let whose = (board.viewer.user_id.as_str(), board.viewer.salt);
    laid.extend(order.arrange(whose, rest, |row| &row.draft.id));
    laid
}

/// The rows a home laid under its first ones at the moment `board` stands at,
/// each its kind and the titles at its head. What nobody dated is left out: the
/// rows written by hand, by a model or by a module.
pub(super) fn past(board: &Board) -> Vec<(String, Vec<String>)> {
    let mut drafts = plan(board, true, Vec::new());
    for draft in &mut drafts {
        if let Some(show) = shelves::newest(&draft.id) {
            draft.ids = board.newest_then(show);
        }
    }
    let drafts = on_disk(board, drafts);
    let rows = Page::new(board).lay(&drafts).into_iter();
    rows.filter(|row| !row.leads()).map(Row::head).collect()
}

/// `drafts` laid across one page in their order, no title in two of them, each
/// dressed like a row of the home.
pub(super) fn laid(board: &Board, drafts: Vec<Draft>) -> Vec<Section> {
    let drafts = on_disk(board, drafts);
    let mut page = Page::new(board);
    let rows = drafts
        .iter()
        .enumerate()
        .filter_map(|(slot, draft)| page.place(slot, draft))
        .collect();
    hydrated(board, rows)
}

fn feature_one(sections: &mut [Section]) {
    let mut collections = sections.iter_mut().filter(|section| section.layout == Layout::Collection);
    collections.next();
    for section in collections {
        section.layout = Layout::Rail;
    }
}

#[cfg(test)]
mod tests {
    use super::super::board::CLAIM_GENRE;
    use super::super::fixtures::{ids_of, seed_many, viewer};
    use super::super::Grounds;
    use super::*;
    use crate::services::reco::genre::COMEDY;
    use crate::test_support;

    #[test]
    fn a_row_that_claims_its_titles_leaves_half_of_them_to_the_rows_after_it() {
        let state = test_support::test_state();
        let films = seed_many(&state, "c", 12, &[COMEDY]);
        let user = viewer(&state, "ann");
        let grounds = Grounds::read(&state, &state.db, &user);
        let board = grounds.board(&state, &state.db, "en");
        let claiming = Draft::rail("genre:35", "Comedy".into(), films.clone()).claiming(CLAIM_GENRE);
        let any = Draft::rail("for-you", "For you".into(), films.clone());

        let sections = laid(&board, vec![claiming, any]);

        let held: Vec<Vec<&str>> = sections.iter().map(ids_of).collect();
        assert_eq!(held, [&films[..6], &films[6..]]);
    }

    #[test]
    fn a_row_runs_shorter_in_a_small_library_and_never_past_twenty() {
        assert_eq!(row_cap(10), 8);
        assert_eq!(row_cap(78), 13);
        assert_eq!(row_cap(600), 20);
    }

    fn drawn(id: &str, layout: Layout) -> Section {
        Section {
            layout,
            ..Section::rail(id, id.to_string(), None, Vec::new())
        }
    }

    #[test]
    fn a_page_features_one_collection_and_draws_the_others_as_rails() {
        let mut sections = vec![
            drawn("for-you", Layout::Rail),
            drawn("themed:christmas", Layout::Collection),
            drawn("curated:nolan", Layout::Collection),
        ];

        feature_one(&mut sections);

        let layouts: Vec<Layout> = sections.iter().map(|section| section.layout).collect();
        assert_eq!(layouts, [Layout::Rail, Layout::Collection, Layout::Rail]);
    }
}
