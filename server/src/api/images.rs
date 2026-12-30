//! Artwork endpoints: inline SVG poster placeholders, locally-cached WebP/JPEG
//! artwork, and the composited landscape "card" JPEG for Samsung TV preview tiles.

use std::path::PathBuf;

use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::Response;
use serde::Deserialize;

use crate::api::error::json_error;
use crate::api::splash;
use crate::api::util::blocking;
use crate::infra::image::{logo_on, make_sized_rendition_behind, Ground, SizedRendition, WIDTHS};
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

mod card;
mod posters;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/shows/{id}/poster", get(posters::show_poster))
        .route("/items/{id}/poster", get(posters::item_poster))
        .route("/items/{id}/card", get(card::item_card))
        .route("/images/{name}", get(image))
        .route("/images/splash/{draw}", get(splash::first_picture))
}

const WIDEST_IMAGE: u32 = WIDTHS[WIDTHS.len() - 1];

const LONGEST_IMAGE_NAME: usize = 128;

// Past the widest bucket there is nothing sharper to serve, so the ask is
// capped instead of falling through to the master: one rendition, one URL.
fn bucket_for(width: u32) -> u32 {
    WIDTHS
        .iter()
        .copied()
        .find(|b| *b >= width)
        .unwrap_or(WIDEST_IMAGE)
}

#[derive(Debug, Deserialize)]
pub struct ImageQuery {
    pub w: Option<u32>,
    pub on: Option<Ground>,
}

/// `GET /api/images/:name?w=` → locally-cached WebP artwork (poster/backdrop).
/// `?w=` snaps up to the next of [`WIDTHS`] and is capped at the
/// widest one; omit it for the stored master. Immutable, content-addressed
/// filenames → cache forever, except the master standing in for a width not
/// cut yet, which no cache keeps. `?on=dark` or `?on=light` asks for a logo
/// that shows on such a page: one that would vanish into it is redrawn as a
/// PNG, whole, and any other is answered as it is.
pub async fn image(
    State(state): State<SharedState>,
    Path(name): Path<String>,
    Query(q): Query<ImageQuery>,
) -> Response {
    if !is_cache_name(&name) {
        return json_error(StatusCode::BAD_REQUEST, "invalid image name");
    }
    if let Some(resp) = ready_response(&state, &name, &q).await {
        return resp;
    }

    if let Some(resp) = master_response(&state, &name, &q).await {
        return resp;
    }

    // Every rendition is cut from the master it is named after, so a cleared
    // master is what gets put back before any of them is tried.
    let master = master_name(&name);
    put_master_back(&state, master).await;

    // Sized rendition: cut once behind the request (cwebp/ffmpeg, two at a
    // time) while the master stands in, then served from disk forever.
    if let Some(resp) = sized_rendition_response(&state, &name, &q).await {
        return resp;
    }

    // JPEG rendition for Samsung TV preview tiles (the carousel rejects WebP).
    // `<hash>.webp.jpg` → transcode the cached `<hash>.webp` on demand.
    if master != name {
        make_jpeg_rendition(&state, master).await;
    }

    let path = crate::infra::image::images_dir(&state.config.data_dir).join(&name);
    match read_image(&state, path).await {
        Some(bytes) => image_response(bytes, content_type_for(&name)),
        None => json_error(StatusCode::NOT_FOUND, "image not found"),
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
    if tokio::fs::metadata(&master_path).await.is_err() {
        crate::services::art_refill::refill(state, master).await;
    }
}

#[tracing::instrument(level = "trace", skip_all)]
async fn read_image(state: &SharedState, path: PathBuf) -> Option<Vec<u8>> {
    let data_dir = state.config.data_dir.clone();
    let read = blocking(move || Ok(crate::infra::image::read_picture(&data_dir, &path).ok()));
    read.await.ok().flatten()
}

async fn ready_response(state: &SharedState, name: &str, q: &ImageQuery) -> Option<Response> {
    match redrawn_response(state, name, q).await {
        Some(resp) => Some(resp),
        None => on_hand_response(state, name, q).await,
    }
}

async fn redrawn_response(state: &SharedState, name: &str, q: &ImageQuery) -> Option<Response> {
    let ground = q.on?;
    put_master_back(state, name).await;
    let (data_dir, logo) = (state.config.data_dir.clone(), name.to_string());
    let drawn = blocking(move || Ok(logo_on(&data_dir, &logo, ground))).await;
    Some(image_response(drawn.ok()??, "image/png"))
}

async fn on_hand_response(state: &SharedState, name: &str, q: &ImageQuery) -> Option<Response> {
    let data_dir = &state.config.data_dir;
    let held = match sized_width(name, q) {
        Some(width) => crate::infra::image::held_sized_rendition(data_dir, name, width)?,
        None => SizedRendition::Master,
    };
    let (path, content_type) = match held {
        SizedRendition::Made(path, content_type) => (path, content_type),
        _ => (
            crate::infra::image::images_dir(data_dir).join(name),
            content_type_for(name),
        ),
    };
    let bytes = read_image(state, path).await?;
    Some(image_response(bytes, content_type))
}

async fn master_response(state: &SharedState, name: &str, q: &ImageQuery) -> Option<Response> {
    let width = sized_width(name, q)?;
    let (data_dir, picture) = (state.config.data_dir.clone(), name.to_string());
    let read = blocking(move || Ok(crate::infra::image::master_at(&data_dir, &picture, width)));
    let (master, sized) = read.await.ok()??;
    Some(match sized {
        SizedRendition::Unmade => {
            make_sized_rendition_behind(&state.config.data_dir, name, width);
            standing_in(name, master)
        }
        _ => image_response(master, content_type_for(name)),
    })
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
            let Some(bytes) = read_image(state, path).await else {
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
    let master = crate::infra::image::images_dir(&state.config.data_dir).join(name);
    make_sized_rendition_behind(&state.config.data_dir, name, width);
    let bytes = read_image(state, master).await?;
    Some(standing_in(name, bytes))
}

fn standing_in(name: &str, master: Vec<u8>) -> Response {
    let mut response = image_response(master, content_type_for(name));
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

async fn make_jpeg_rendition(state: &SharedState, master: &str) {
    let data_dir = state.config.data_dir.clone();
    let webp = master.to_string();
    let _ = blocking(move || Ok(crate::infra::image::jpeg_rendition(&data_dir, &webp))).await;
}

fn content_type_for(name: &str) -> &'static str {
    match name.rsplit_once('.') {
        Some((_, "png")) => "image/png",
        Some((_, "jpg")) => "image/jpeg",
        _ => "image/webp",
    }
}

fn image_response(bytes: Vec<u8>, content_type: &str) -> Response {
    Response::builder()
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
        .body(Body::from(bytes))
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_samsung_tile_is_named_after_the_webp_it_is_cut_from() {
        assert_eq!(master_name("abcd.webp.jpg"), "abcd.webp");
        assert_eq!(master_name("abcd.webp"), "abcd.webp");
        assert_eq!(master_name("logo.png"), "logo.png");
        assert_eq!(master_name("photo.jpg"), "photo.jpg");
    }

    #[test]
    fn a_name_of_the_cache_is_one_plain_file_name_of_at_most_128_letters() {
        let named = |length| is_cache_name(&"a".repeat(length));

        assert_eq!((named(0), named(128), named(129)), (false, true, false));
        assert!(is_cache_name("feed-feed_1.webp.jpg"));
        assert!(!is_cache_name("..") && !is_cache_name("a/b.webp"));
    }

    #[test]
    fn a_width_snaps_up_to_the_next_bucket() {
        assert!(WIDTHS.windows(2).all(|pair| pair[0] < pair[1]));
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
