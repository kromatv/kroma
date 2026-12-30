//! The composited landscape "card" JPEG of a title.

use std::path::Path as FsPath;

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::Response;
use serde::Deserialize;

use super::{image_response, posters};
use crate::api::card::{render, Card};
use crate::api::error::json_error;
use crate::api::util::{blocking, query};
use crate::db;
use crate::i18n::ContentLocale;
use crate::infra::image::{card_base_png, card_logo_png, redrawn, Ground, PUBLIC_PREFIX};
use crate::model::{Kind, MediaItem, Metadata};
use crate::state::SharedState;

#[derive(Debug, Deserialize)]
pub struct CardQuery {
    pub label: Option<String>,
    pub progress: Option<f32>,
    pub w: Option<u32>,
}

struct Art {
    webp: String,
    logo: Option<String>,
}

/// `GET /api/items/:id/card?label=&progress=&w=` → a 16:9 landscape JPEG "card"
/// (backdrop + category badge + KROMA brand logo + title-treatment logo):
/// 640×360 for Samsung TV Smart Hub preview tiles, 1280×720 (`w>640`) for the
/// Apple TV Top Shelf.
pub async fn item_card(
    State(state): State<SharedState>,
    Path(id): Path<String>,
    (Query(q), ContentLocale(locale)): (Query<CardQuery>, ContentLocale),
) -> Result<Response, Response> {
    let item = posters::localized_item(&state, id, locale).await?;
    let show = show_metadata(&state, &item, locale).await?;
    let art = art_of(item.metadata.as_ref(), show.as_ref())
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no artwork for card"))?;
    let data_dir = state.config.data_dir.clone();
    let card = blocking(move || composite(&data_dir, &art, &q)).await?;
    match card {
        Some(jpeg) => Ok(image_response(jpeg, "image/jpeg")),
        None => Err(json_error(StatusCode::NOT_FOUND, "artwork unavailable")),
    }
}

// An episode's own metadata holds only its still (in `backdropUrl`) and no
// title logo: art and logo come from the show instead, so an episode card
// looks like a movie card.
async fn show_metadata(
    state: &SharedState,
    item: &MediaItem,
    locale: &'static str,
) -> Result<Option<Metadata>, Response> {
    let Some(show_id) = item.show_id.clone().filter(|_| item.kind == Kind::Episode) else {
        return Ok(None);
    };
    query(&state.db, move |pool| {
        let mut metadata = db::show_metadata(&pool, &show_id)?;
        if let Some(metadata) = &mut metadata {
            db::localize::overlay_show_metadata(&pool, &show_id, metadata, locale)?;
        }
        Ok(metadata)
    })
    .await
}

// Prefer the 16:9 backdrop; fall back to the episode still, then the
// poster. All must be locally cached (a `/api/images/<hash>.webp` path)
// to composite.
fn art_of(own: Option<&Metadata>, show: Option<&Metadata>) -> Option<Art> {
    let pictures = [
        show.and_then(|m| m.backdrop_url.as_deref()),
        own.and_then(|m| m.backdrop_url.as_deref()),
        own.and_then(|m| m.poster_url.as_deref()),
        show.and_then(|m| m.poster_url.as_deref()),
    ];
    let logo = own
        .and_then(|m| m.logo_url.as_deref())
        .or_else(|| show.and_then(|m| m.logo_url.as_deref()));
    Some(Art {
        webp: pictures.into_iter().flatten().find_map(cached_name)?,
        logo: logo.and_then(cached_name),
    })
}

fn cached_name(url: &str) -> Option<String> {
    url.strip_prefix(PUBLIC_PREFIX).map(str::to_string)
}

fn composite(data_dir: &FsPath, art: &Art, asked: &CardQuery) -> anyhow::Result<Option<Vec<u8>>> {
    let scale = if asked.w.unwrap_or(640) > 640 { 2 } else { 1 };
    let Some(base_path) = card_base_png(data_dir, &art.webp, scale) else {
        return Ok(None);
    };
    let base = std::fs::read(&base_path)?;
    let logo = art
        .logo
        .as_deref()
        .and_then(|name| card_logo_png(data_dir, name, scale))
        .and_then(|path| std::fs::read(&path).ok())
        .map(|png| redrawn(&png, Ground::Dark).unwrap_or(png));
    Ok(render(&Card {
        base_png: &base,
        label: asked.label.as_deref().unwrap_or_default(),
        logo_png: logo.as_deref(),
        progress: asked.progress,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn metadata(backdrop: Option<&str>, poster: Option<&str>, logo: Option<&str>) -> Metadata {
        Metadata {
            backdrop_url: backdrop.map(str::to_string),
            poster_url: poster.map(str::to_string),
            logo_url: logo.map(str::to_string),
            ..Metadata::default()
        }
    }

    fn cut_from(own: &Metadata, show: &Metadata) -> Option<(String, Option<String>)> {
        art_of(Some(own), Some(show)).map(|art| (art.webp, art.logo))
    }

    #[test]
    fn an_episode_card_is_cut_from_the_widest_picture_its_show_or_it_has() {
        let own = metadata(
            Some("/api/images/still.webp"),
            Some("/api/images/own.webp"),
            None,
        );
        let wide = metadata(
            Some("/api/images/wide.webp"),
            Some("/api/images/show.webp"),
            None,
        );
        let tall = metadata(None, Some("/api/images/show.webp"), None);
        let bare = Metadata::default();

        let webp = |own, show| cut_from(own, show).map(|(webp, _)| webp);

        assert_eq!(webp(&own, &wide).as_deref(), Some("wide.webp"));
        assert_eq!(webp(&own, &tall).as_deref(), Some("still.webp"));
        assert_eq!(webp(&bare, &tall).as_deref(), Some("show.webp"));
        assert_eq!(webp(&bare, &bare), None);
    }

    #[test]
    fn a_picture_that_is_not_kept_here_is_passed_over() {
        let own = metadata(
            Some("https://pictures.test/still.jpg"),
            Some("/api/images/own.webp"),
            None,
        );

        let art = art_of(Some(&own), None).map(|art| art.webp);

        assert_eq!(art.as_deref(), Some("own.webp"));
    }

    #[test]
    fn a_title_keeps_its_own_logo_and_borrows_its_shows_only_without_one() {
        let picture = Some("/api/images/wide.webp");
        let show = metadata(picture, None, Some("/api/images/show.png"));
        let own = metadata(picture, None, Some("/api/images/own.png"));
        let elsewhere = metadata(picture, None, Some("https://pictures.test/own.png"));

        let without = Metadata::default();

        let logo = |own| cut_from(own, &show).and_then(|(_, logo)| logo);

        assert_eq!(logo(&own).as_deref(), Some("own.png"));
        assert_eq!(logo(&without).as_deref(), Some("show.png"));
        assert_eq!(logo(&elsewhere), None);
    }
}
