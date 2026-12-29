//! The rows a browse page lays across its grid, kept to the page's kind: what
//! resembles a title the viewer liked, the people they come back to, what has
//! waited longest to be watched, a decade, a genre, the acclaimed.

use std::collections::HashMap;

use crate::model::Layout;
use crate::services::reco::Scored;

use super::board::{Board, Draft, Starts, FETCH};
use super::browse::{Browse, BrowseSort};

const UNWATCHED_FOR_DAYS: i64 = 180;
const DAY: i64 = 86_400;
const DECADES: usize = 3;
const MIN_DECADE_ITEMS: usize = 6;
const DECADE_HEAD: usize = 5;
const FIRST_DECADE: u32 = 1900;

impl<'a> Board<'a> {
    /// The rows of `browse` worth laying across its grid, one of each kind in
    /// turn, led by the kind `sort` gives a sense to.
    pub(super) fn strips(&self, browse: Browse, sort: BrowseSort) -> Vec<Draft> {
        let mut families: Vec<std::vec::IntoIter<Draft>> =
            self.by_taste(self.families(sort, browse)).into_iter().map(Vec::into_iter).collect();
        let mut out = Vec::new();
        loop {
            let before = out.len();
            for family in &mut families {
                out.extend(family.next().map(|draft| {
                    self.kept_to(browse, draft).drawn(Layout::Wide).starting(Starts::Nowhere)
                }));
            }
            if out.len() == before {
                return out;
            }
        }
    }

    fn by_taste(&self, mut families: Vec<Vec<Draft>>) -> Vec<Vec<Draft>> {
        let Some(order) = self.state.home.learnt.get(self.pool).rows else {
            return families;
        };
        let mut rest = families.split_off(1);
        rest.retain(|family| !family.is_empty());
        let whose = (self.viewer.user_id.as_str(), self.viewer.salt);
        families.extend(order.arrange(whose, rest, |family| &family[0].id));
        families
    }

    fn families(&self, sort: BrowseSort, browse: Browse) -> Vec<Vec<Draft>> {
        let because = self.because();
        let people = self.people();
        let unwatched: Vec<Draft> = self.long_unwatched(browse).into_iter().collect();
        let decades = self.decades(browse);
        let genres = self.genres();
        let acclaimed: Vec<Draft> = self.acclaimed().into_iter().collect();
        match sort {
            BrowseSort::Release => vec![decades, because, people, unwatched, genres, acclaimed],
            BrowseSort::Rating => vec![acclaimed, because, people, unwatched, genres, decades],
            BrowseSort::Added | BrowseSort::Title => {
                vec![unwatched, because, people, genres, decades, acclaimed]
            }
        }
    }

    fn long_unwatched(&self, browse: Browse) -> Option<Draft> {
        let before = self.viewer.now - UNWATCHED_FOR_DAYS * DAY;
        let members = self
            .ranked
            .iter()
            .map(|s| s.title)
            .filter(|title| browse.holds(title) && (1..before).contains(&title.facts.added_at));
        let mut draft = Draft::rail("unwatched", self.t("content.longUnwatched", &[]), Self::ids(members, FETCH));
        draft.reason = Some(self.t("content.longUnwatchedReason", &[]));
        Some(draft)
    }

    fn decades(&self, browse: Browse) -> Vec<Draft> {
        let open: Vec<&Scored<'a>> = self.ranked.iter().filter(|s| browse.holds(s.title)).collect();
        let mut by: HashMap<u32, Vec<&Scored<'a>>> = HashMap::new();
        for scored in &open {
            if let Some(year) = scored.title.facts.year.filter(|year| *year >= FIRST_DECADE) {
                by.entry(year / 10 * 10).or_default().push(scored);
            }
        }
        let mut rows: Vec<(f32, u32, Vec<&Scored<'a>>)> = by
            .into_iter()
            .filter(|(_, members)| members.len() >= MIN_DECADE_ITEMS && members.len() * 2 <= open.len())
            .map(|(decade, members)| (members.iter().take(DECADE_HEAD).map(|s| s.score).sum(), decade, members))
            .collect();
        rows.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
        rows.into_iter()
            .take(DECADES)
            .map(|(_, decade, members)| self.decade(decade, members))
            .collect()
    }

    fn decade(&self, decade: u32, members: Vec<&Scored<'a>>) -> Draft {
        let label = if decade >= 2000 { decade.to_string() } else { format!("{:02}", decade % 100) };
        let heading = self.t("content.decade", &[("decade", &label)]);
        let ids = Self::ids(members.into_iter().map(|s| s.title), FETCH);
        Draft::rail(format!("decade:{decade}"), heading, ids).at_least(MIN_DECADE_ITEMS)
    }
}
