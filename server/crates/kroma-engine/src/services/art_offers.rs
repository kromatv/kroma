//! The pictures TMDB has for a title, offered to whoever manages the library in
//! place of the one it shows (MEDIA-61).

use anyhow::Result;
use kroma_requests::tmdb::IMG;
use serde::Serialize;

use crate::db::art_beside::{season_of, BACKDROP, LOGO, POSTER, SEASON, STILL};
use crate::db::metadata_core::SHOW;
use crate::db::{self, Pool};
use crate::infra::image::is_copy_of;
use crate::infra::metadata::{kept_title_images, Pictured, TitleImages, TmdbImage};
use crate::model::Metadata;
use crate::services::art_chosen::is_offered;
use crate::services::art_shown::{shown, Shown};
use crate::services::remote_art::Art;

const ENGLISH: &str = "en";

/// One picture TMDB has for a title: its file name, where a small copy of it is
/// served, the language of the words drawn on it (`fr`), None when it has none,
/// its size, and whether the title shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Offer {
    pub file: String,
    pub preview_url: String,
    pub language: Option<String>,
    pub width: u32,
    pub height: u32,
    pub current: bool,
}

/// The pictures TMDB has for each picture of a title. It has no banners.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Offers {
    pub poster: Vec<Offer>,
    pub backdrop: Vec<Offer>,
    pub logo: Vec<Offer>,
    pub still: Vec<Offer>,
}

/// Who the pictures are offered to: the server's TMDB key, the language TMDB is
/// read in for them (`fr-FR`) and the locale they read the catalog in.
#[derive(Debug, Clone, Copy)]
pub struct Asker<'a> {
    pub api_key: &'a str,
    pub language: &'a str,
    pub locale: &'a str,
}

/// The pictures TMDB has for the `kind` title `id`. A poster and a logo in the
/// asker's language come first, then English ones and ones with no words; a
/// backdrop and a still with no words come first. None are offered for a title
/// KROMA did not recognize. An error when TMDB could not be asked.
pub fn offers(pool: &Pool, title: (&str, &str), asker: Asker<'_>) -> Result<Offers> {
    let Some(of) = pictured(pool, title)? else {
        return Ok(Offers::default());
    };
    let TitleImages {
        posters,
        backdrops,
        logos,
        stills,
    } = kept_title_images(pool, asker.api_key, of)?;
    let Shown {
        poster,
        backdrop,
        logo,
        still,
        ..
    } = shown(pool, title, asker.locale)?;
    let reader = asker.language.split('-').next().unwrap_or(ENGLISH);
    let offered = |role, url: Option<String>, images| Wall { role, reader, url }.offers(images);
    Ok(Offers {
        poster: offered(POSTER, poster, posters),
        backdrop: offered(BACKDROP, backdrop, backdrops),
        logo: offered(LOGO, logo, logos),
        still: offered(STILL, still, stills),
    })
}

fn pictured(pool: &Pool, (kind, id): (&str, &str)) -> Result<Option<Pictured>> {
    match kind {
        SHOW => Ok(show_on_tmdb(pool, id)?.map(Pictured::Show)),
        SEASON => {
            let Some((show, number)) = season_of(id) else {
                return Ok(None);
            };
            let show = show_on_tmdb(pool, show)?;
            Ok(show.map(|show| Pictured::Season { show, number }))
        }
        _ => item_on_tmdb(pool, id),
    }
}

fn item_on_tmdb(pool: &Pool, id: &str) -> Result<Option<Pictured>> {
    let Some(item) = db::get_item(pool, id)? else { return Ok(None) };
    let Some(show) = &item.show_id else {
        return Ok(item.metadata.and_then(id_on_tmdb).map(Pictured::Movie));
    };
    let Some((season, number)) = item.season.zip(item.episode) else { return Ok(None) };
    let show = show_on_tmdb(pool, show)?;
    Ok(show.map(|show| Pictured::Episode {
        show,
        season,
        number,
    }))
}

fn show_on_tmdb(pool: &Pool, id: &str) -> Result<Option<u64>> {
    Ok(db::show_metadata(pool, id)?.and_then(id_on_tmdb))
}

fn id_on_tmdb(meta: Metadata) -> Option<u64> {
    (meta.tmdb_id > 0).then_some(meta.tmdb_id)
}

struct Renditions {
    preview: &'static str,
    fetched: &'static str,
    kept: &'static str,
}

fn renditions(role: &str) -> Renditions {
    let (preview, fetched, kept) = match role {
        BACKDROP => ("w500", "w1280", "original"),
        LOGO => ("w300", "w500", "original"),
        STILL => ("w500", "w1280", "w1280"),
        _ => ("w342", "w500", "w780"),
    };
    Renditions {
        preview,
        fetched,
        kept,
    }
}

/// The rendition of TMDB's picture named `file` that is kept once it is chosen
/// as a title's `role`, or None when `file` does not name one.
pub(super) fn kept_rendition<'a>(role: &str, file: &'a str) -> Option<Art<'a>> {
    Art::parse(renditions(role).kept, file)
}

struct Wall<'a> {
    role: &'a str,
    reader: &'a str,
    url: Option<String>,
}

impl Wall<'_> {
    fn offers(&self, mut images: Vec<TmdbImage>) -> Vec<Offer> {
        images.sort_by_key(|image| self.rank(image.language.as_deref()));
        images.into_iter().map(|image| self.offer(image)).collect()
    }

    fn rank(&self, language: Option<&str>) -> u8 {
        let wordless_first = matches!(self.role, BACKDROP | STILL);
        match language {
            None if wordless_first => 0,
            Some(code) if code == self.reader => 1,
            Some(ENGLISH) => 2,
            None => 3,
            Some(_) => 4,
        }
    }

    fn offer(&self, image: TmdbImage) -> Offer {
        let Renditions { preview, .. } = renditions(self.role);
        Offer {
            preview_url: format!("{IMG}/{preview}/{}", image.file),
            current: self.shows(&image.file),
            file: image.file,
            language: image.language,
            width: image.width,
            height: image.height,
        }
    }

    fn shows(&self, file: &str) -> bool {
        let fetched = format!("{IMG}/{}/{file}", renditions(self.role).fetched);
        self.url
            .as_deref()
            .is_some_and(|url| is_offered(url, file) || is_copy_of(url, &fetched))
    }
}

#[cfg(test)]
mod tests;
