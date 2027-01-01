use anyhow::Result;

use crate::db::{self, Pool};
use crate::model::{Kind, MediaItem, ShowDetail};
use crate::services::pipeline::stage::Stage;
use crate::services::pipeline::stages::{
    credits, embed, faces, markers, metadata, preview, probe, songs, storyboard, subtitles,
};

const FILM: &[&Stage] = &[
    &probe::STAGE,
    &metadata::STAGE,
    &storyboard::STAGE,
    &preview::STAGE,
    &songs::STAGE,
    &faces::STAGE,
    &subtitles::STAGE,
    &credits::STAGE,
    &embed::STAGE,
];

const EPISODE: &[&Stage] = &[
    &probe::STAGE,
    &storyboard::STAGE,
    &preview::STAGE,
    &songs::STAGE,
    &faces::STAGE,
    &subtitles::STAGE,
    &markers::STAGE,
];

const SHOW: &[&Stage] = &[
    &probe::STAGE,
    &metadata::STAGE,
    &storyboard::STAGE,
    &preview::STAGE,
    &songs::STAGE,
    &faces::STAGE,
    &subtitles::STAGE,
    &markers::STAGE,
    &embed::STAGE,
];

pub(super) enum Element<'a> {
    Item(&'a str, Option<Box<MediaItem>>),
    Show(&'a str, Option<Box<ShowDetail>>),
}

impl<'a> Element<'a> {
    pub(super) fn load(db: &Pool, kind: &str, id: &'a str) -> Result<Self> {
        Ok(if kind == "show" {
            Element::Show(id, db::get_show(db, id)?.map(Box::new))
        } else {
            Element::Item(id, db::get_item(db, id)?.map(Box::new))
        })
    }

    pub(super) fn id(&self) -> &'a str {
        match self {
            Element::Item(id, _) | Element::Show(id, _) => id,
        }
    }

    pub(super) fn metadata_kind(&self) -> &'static str {
        match self {
            Element::Item(..) => db::metadata_core::ITEM,
            Element::Show(..) => db::metadata_core::SHOW,
        }
    }

    pub(super) fn is_film(&self) -> bool {
        matches!(self, Element::Item(_, Some(item)) if item.kind == Kind::Movie)
    }

    pub(super) fn stages(&self) -> Option<&'static [&'static Stage]> {
        match self {
            Element::Item(_, item) => item.as_ref().map(|item| match item.kind {
                Kind::Movie | Kind::Video => FILM,
                _ => EPISODE,
            }),
            Element::Show(_, show) => show.as_ref().map(|_| SHOW),
        }
    }

    pub(super) fn videos(&self) -> Vec<(&str, Option<&MediaItem>)> {
        match self {
            Element::Item(id, item) => vec![(id, item.as_deref())],
            Element::Show(_, show) => show
                .iter()
                .flat_map(|show| &show.seasons)
                .flat_map(|season| &season.episodes)
                .map(|episode| (episode.id.as_str(), Some(episode)))
                .collect(),
        }
    }

    pub(super) fn season_keys(&self) -> Vec<String> {
        match self {
            Element::Item(_, item) => item.as_deref().and_then(season_key).into_iter().collect(),
            Element::Show(id, show) => show
                .iter()
                .flat_map(|show| &show.seasons)
                .map(|season| format!("{id}#{}", season.number))
                .collect(),
        }
    }
}

fn season_key(item: &MediaItem) -> Option<String> {
    let show_id = item.show_id.as_ref()?;
    let season = item.season?;
    Some(format!("{show_id}#{season}"))
}
