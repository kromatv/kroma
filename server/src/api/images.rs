//! Artwork endpoints: inline SVG poster placeholders, locally-cached WebP/JPEG
//! artwork, and the composited landscape "card" JPEG for Samsung TV preview tiles.

use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::Response;
use serde::Deserialize;

use crate::api::error::json_error;
use crate::api::util::{blocking, query};
use crate::db;
use crate::i18n::ContentLocale;
use crate::infra::image::SizedRendition;
use crate::model::Kind;
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

mod posters;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/shows/{id}/poster", get(posters::show_poster))
        .route("/items/{id}/poster", get(posters::item_poster))
        .route("/items/{id}/card", get(item_card))
        .route("/images/{name}", get(image))
}

// A fixed bucket set keeps the on-disk cache bounded and lets clients asking
// for similar widths share a rendition. 1280 is the top rung because a backdrop
// master is a TMDB w1280 (see `infra::metadata::client`): that ask is the
// master itself, served as stored, since a rendition is only cut when it shrinks.
const IMAGE_WIDTHS: [u32; 7] = [160, 240, 320, 480, 780, 960, 1280];

const WIDEST_IMAGE: u32 = IMAGE_WIDTHS[IMAGE_WIDTHS.len() - 1];

const LONGEST_IMAGE_NAME: usize = 128;

// Past the widest bucket there is nothing sharper to serve, so the ask is
// capped instead of falling through to the master: one rendition, one URL.
fn bucket_for(width: u32) -> u32 {
    IMAGE_WIDTHS
        .iter()
        .copied()
        .find(|b| *b >= width)
        .unwrap_or(WIDEST_IMAGE)
}

#[derive(Debug, Deserialize)]
pub struct ImageQuery {
    pub w: Option<u32>,
}

/// `GET /api/images/:name?w=` → locally-cached WebP artwork (poster/backdrop).
/// `?w=` snaps up to the next [`IMAGE_WIDTHS`] bucket and is capped at the
/// widest one; omit it for the stored master. Immutable, content-addressed
/// filenames → cache forever, except the master standing in for a width not
/// cut yet, which no cache keeps.
pub async fn image(
    State(state): State<SharedState>,
    Path(name): Path<String>,
    Query(q): Query<ImageQuery>,
) -> Response {
    if !is_cache_name(&name) {
        return json_error(StatusCode::BAD_REQUEST, "invalid image name");
    }
    if let Some(resp) = on_hand_response(&state, &name, &q).await {
        return resp;
    }

    // Every rendition is cut from the master it is named after, so a cleared
    // master is what gets put back before any of them is tried.
    put_master_back(&state, master_name(&name)).await;

    // Sized rendition: cut once behind the request (cwebp/ffmpeg, two at a
    // time) while the master stands in, then served from disk forever.
    if let Some(resp) = sized_rendition_response(&state, &name, &q).await {
        return resp;
    }

    // JPEG rendition for Samsung TV preview tiles (the carousel rejects WebP).
    // `<hash>.webp.jpg` → transcode the cached `<hash>.webp` on demand.
    if let Some(resp) = jpeg_rendition_response(&state, &name).await {
        return resp;
    }

    let path = crate::infra::image::images_dir(&state.config.data_dir).join(&name);
    match read_image(&path).await {
        Ok(bytes) => image_response(bytes, content_type_for(&name)),
        Err(_) => json_error(StatusCode::NOT_FOUND, "image not found"),
    }
}

fn is_cache_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= LONGEST_IMAGE_NAME
        && !name.contains("..")
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

#[tracing::instrument(level = "trace", skip_all)]
async fn put_master_back(state: &SharedState, master: &str) {
    let master_path = crate::infra::image::images_dir(&state.config.data_dir).join(master);
    if !tokio::fs::try_exists(&master_path).await.unwrap_or(false) {
        crate::services::art_refill::refill(state, master).await;
    }
}

#[tracing::instrument(level = "trace", skip_all)]
async fn read_image(path: &std::path::Path) -> std::io::Result<Vec<u8>> {
    tokio::fs::read(path).await
}

async fn on_hand_response(state: &SharedState, name: &str, q: &ImageQuery) -> Option<Response> {
    let (path, content_type) = on_hand(&state.config.data_dir, name, q)?;
    let bytes = read_image(&path).await.ok()?;
    Some(image_response(bytes, content_type))
}

fn on_hand(
    data_dir: &std::path::Path,
    name: &str,
    q: &ImageQuery,
) -> Option<(std::path::PathBuf, &'static str)> {
    let master = crate::infra::image::images_dir(data_dir).join(name);
    let Some(width) = sized_width(name, q) else {
        return (master_name(name) == name).then(|| (master, content_type_for(name)));
    };
    match crate::infra::image::held_sized_rendition(data_dir, name, width)? {
        SizedRendition::Made(path, content_type) => Some((path, content_type)),
        held => (held == SizedRendition::Master).then(|| (master, content_type_for(name))),
    }
}

fn sized_width(name: &str, q: &ImageQuery) -> Option<u32> {
    q.w.filter(|_| name.ends_with(".webp")).map(bucket_for)
}

fn master_name(name: &str) -> &str {
    name.strip_suffix(".jpg")
        .filter(|s| s.ends_with(".webp"))
        .unwrap_or(name)
}

async fn sized_rendition_response(
    state: &SharedState,
    name: &str,
    q: &ImageQuery,
) -> Option<Response> {
    let width = sized_width(name, q)?;
    let data_dir = state.config.data_dir.clone();
    let sized_name = name.to_string();
    let on_hand = blocking(move || {
        Ok(crate::infra::image::sized_rendition(
            &data_dir,
            &sized_name,
            width,
        ))
    })
    .await;
    match on_hand {
        Ok(Some(SizedRendition::Made(path, content_type))) => {
            let Ok(bytes) = read_image(&path).await else {
                crate::infra::image::forget_sized_rendition(&state.config.data_dir, name, width);
                return None;
            };
            Some(image_response(bytes, content_type))
        }
        Ok(Some(SizedRendition::Unmade)) => standing_in_response(state, name, width).await,
        _ => None,
    }
}

async fn standing_in_response(state: &SharedState, name: &str, width: u32) -> Option<Response> {
    crate::infra::image::make_sized_rendition_behind(&state.config.data_dir, name, width);
    let master = crate::infra::image::images_dir(&state.config.data_dir).join(name);
    let bytes = read_image(&master).await.ok()?;
    let mut response = image_response(bytes, content_type_for(name));
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    Some(response)
}

async fn jpeg_rendition_response(state: &SharedState, name: &str) -> Option<Response> {
    let webp = name.strip_suffix(".jpg").filter(|s| s.ends_with(".webp"))?;
    let data_dir = state.config.data_dir.clone();
    let webp = webp.to_string();
    let made = blocking(move || Ok(crate::infra::image::jpeg_rendition(&data_dir, &webp))).await;
    Some(match made {
        Ok(Some(jpg)) => match tokio::fs::read(&jpg).await {
            Ok(bytes) => image_response(bytes, "image/jpeg"),
            Err(_) => json_error(StatusCode::NOT_FOUND, "image not found"),
        },
        _ => json_error(StatusCode::NOT_FOUND, "image not found"),
    })
}

fn content_type_for(name: &str) -> &'static str {
    if name.ends_with(".png") {
        "image/png"
    } else if name.ends_with(".jpg") || name.ends_with(".jpeg") {
        "image/jpeg"
    } else {
        "image/webp"
    }
}

fn image_response(bytes: Vec<u8>, content_type: &str) -> Response {
    Response::builder()
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
        .body(Body::from(bytes))
        .unwrap()
}

#[derive(Debug, Deserialize)]
pub struct CardQuery {
    pub label: Option<String>,
    pub progress: Option<f32>,
    pub w: Option<u32>,
}

/// `GET /api/items/:id/card?label=&progress=&w=` → a 16:9 landscape JPEG "card"
/// (backdrop + category badge + KROMA brand logo + title-treatment logo):
/// 640×360 for Samsung TV Smart Hub preview tiles, 1280×720 (`w>640`) for the
/// Apple TV Top Shelf.
pub async fn item_card(
    State(state): State<SharedState>,
    Path(id): Path<String>,
    Query(q): Query<CardQuery>,
    ContentLocale(locale): ContentLocale,
) -> Result<Response, Response> {
    let item = posters::localized_item(&state, id, locale).await?;

    // An episode's own metadata holds only its w300 still (in `backdropUrl`),
    // which upscales badly and has no title logo: art and logo come from the
    // show instead, so an episode card looks like a movie card.
    let show_meta = match (item.kind, item.show_id.clone()) {
        (Kind::Episode, Some(show_id)) => {
            query(&state.db, move |pool| {
                let Some(mut meta) = db::show_metadata(&pool, &show_id)? else {
                    return Ok(None);
                };
                db::localize::overlay_show_metadata(&pool, &show_id, &mut meta, locale)?;
                Ok(Some(meta))
            })
            .await?
        }
        _ => None,
    };
    let show_meta = show_meta.as_ref();

    // Prefer the 16:9 backdrop; fall back to the episode still, then the
    // poster. All must be locally cached (a `/api/images/<hash>.webp` path)
    // to composite.
    let meta = item.metadata.as_ref();
    let webp = show_meta
        .and_then(|m| m.backdrop_url.as_deref())
        .and_then(cache_name)
        .or_else(|| {
            meta.and_then(|m| m.backdrop_url.as_deref())
                .and_then(cache_name)
        })
        .or_else(|| {
            meta.and_then(|m| m.poster_url.as_deref())
                .and_then(cache_name)
        })
        .or_else(|| {
            show_meta
                .and_then(|m| m.poster_url.as_deref())
                .and_then(cache_name)
        })
        .map(str::to_string);
    let Some(webp) = webp else {
        return Err(json_error(StatusCode::NOT_FOUND, "no artwork for card"));
    };

    // Optional title-treatment logo (cached PNG → bounded overlay PNG).
    let logo = meta
        .and_then(|m| m.logo_url.as_deref())
        .or_else(|| show_meta.and_then(|m| m.logo_url.as_deref()))
        .and_then(cache_name)
        .map(str::to_string);

    let art = CardArt {
        webp,
        logo,
        label: q.label.unwrap_or_default(),
        progress: q.progress,
        scale: if q.w.unwrap_or(640) > 640 { 2 } else { 1 },
    };
    let data_dir = state.config.data_dir.clone();

    let rendered = blocking(move || composite_card(&data_dir, art)).await?;

    let resp = match rendered {
        Some(jpg) => image_response(jpg, "image/jpeg"),
        None => json_error(StatusCode::NOT_FOUND, "artwork unavailable"),
    };
    Ok(resp)
}

struct CardArt {
    webp: String,
    logo: Option<String>,
    label: String,
    progress: Option<f32>,
    scale: u32,
}

fn composite_card(data_dir: &std::path::Path, art: CardArt) -> anyhow::Result<Option<Vec<u8>>> {
    let Some(base_path) = crate::infra::image::card_base_png(data_dir, &art.webp, art.scale) else {
        return Ok(None);
    };
    let base = std::fs::read(&base_path)?;
    let logo_bytes = art
        .logo
        .and_then(|name| crate::infra::image::card_logo_png(data_dir, &name, art.scale))
        .and_then(|path| std::fs::read(&path).ok());
    Ok(crate::api::card::render(&crate::api::card::Card {
        base_png: &base,
        label: &art.label,
        logo_png: logo_bytes.as_deref(),
        progress: art.progress,
    }))
}

fn cache_name(url: &str) -> Option<&str> {
    url.strip_prefix(crate::infra::image::PUBLIC_PREFIX)
}

#[cfg(test)]
mod tests {
    use super::{bucket_for, master_name, IMAGE_WIDTHS};

    #[test]
    fn a_samsung_tile_is_named_after_the_webp_it_is_cut_from() {
        assert_eq!(master_name("abcd.webp.jpg"), "abcd.webp");
        assert_eq!(master_name("abcd.webp"), "abcd.webp");
        assert_eq!(master_name("logo.png"), "logo.png");
        assert_eq!(master_name("photo.jpg"), "photo.jpg");
    }

    #[test]
    fn a_width_snaps_up_to_the_next_bucket() {
        assert!(IMAGE_WIDTHS.windows(2).all(|pair| pair[0] < pair[1]));
        assert_eq!(bucket_for(0), 160);
        assert_eq!(bucket_for(160), 160);
        assert_eq!(bucket_for(161), 240);
        assert_eq!(bucket_for(240), 240);
        assert_eq!(bucket_for(241), 320);
        assert_eq!(bucket_for(720), 780);
        assert_eq!(bucket_for(781), 960);
        assert_eq!(bucket_for(960), 960);
        assert_eq!(bucket_for(961), 1280);
        assert_eq!(bucket_for(1280), 1280);
    }

    #[test]
    fn an_ask_past_the_widest_bucket_is_capped_rather_than_served_the_master() {
        assert_eq!(bucket_for(1281), 1280);
        assert_eq!(bucket_for(2560), 1280);
        assert_eq!(bucket_for(u32::MAX), 1280);
    }
}
