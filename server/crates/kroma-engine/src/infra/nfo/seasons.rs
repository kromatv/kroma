use std::collections::BTreeMap;

use roxmltree::Node;

use super::texts;
use crate::model::title_edit::{TitleEdit, season_name};

pub(super) fn own_edit(season: Node<'_, '_>) -> TitleEdit {
    let name = texts(season, "title")
        .chain(texts(season, "seasonname"))
        .next();
    TitleEdit {
        title: season_name(name),
        overview: texts(season, "plot").next(),
        ..TitleEdit::default()
    }
}

pub(super) fn named_in(show: Node<'_, '_>) -> BTreeMap<u32, TitleEdit> {
    let mut seasons: BTreeMap<u32, TitleEdit> = BTreeMap::new();
    for (number, name) in numbered(show, "namedseason") {
        seasons.entry(number).or_default().title = season_name(Some(name));
    }
    for (number, plot) in numbered(show, "seasonplot") {
        seasons.entry(number).or_default().overview = Some(plot);
    }
    seasons
        .into_iter()
        .map(|(number, edit)| (number, edit.clipped()))
        .filter(|(_, edit)| !edit.is_empty())
        .collect()
}

fn numbered<'a>(show: Node<'a, 'a>, tag: &'a str) -> impl Iterator<Item = (u32, String)> + 'a {
    show.children()
        .filter(move |child| child.has_tag_name(tag))
        .filter_map(|child| {
            let number = child.attribute("number")?.trim().parse().ok()?;
            Some((number, child.text()?.to_string()))
        })
}
