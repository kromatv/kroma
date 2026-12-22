use axum::http::StatusCode;
use axum::response::Response;
use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::hls::Pipeline;
use kroma_media::offline::{Recipe, Subtitle, Video};
use kroma_media::subtitles::is_text_codec;

use super::audio_args::{download_audio_args, kept_tracks};
use super::small;
use super::{DownloadQuery, Size};
use crate::api::error::json_error;
use crate::api::stream::external_subtitles::every_beside;
use crate::api::util::query;
use crate::api::visibility::{self, Title, Viewer};
use crate::db;
use crate::model::MediaItem;
use crate::state::SharedState;

pub(super) struct Downloadable {
    pub item: MediaItem,
    pub input: String,
}

pub(super) async fn downloadable(
    state: &SharedState,
    viewer: &Viewer,
    id: String,
) -> Result<Downloadable, Response> {
    visibility::gate(state, viewer, Title::Item(&id)).await?;
    let item = query(&state.db, move |pool| db::get_item(&pool, &id))
        .await?
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "item not found"))?;
    let input = item
        .abs_path
        .clone()
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no file for item"))?;
    if !media_file_on_disk(&input).await {
        return Err(json_error(
            StatusCode::NOT_FOUND,
            "media file unavailable (mount offline?)",
        ));
    }
    Ok(Downloadable { item, input })
}

#[tracing::instrument(level = "trace", skip_all)]
async fn media_file_on_disk(input: &str) -> bool {
    tokio::fs::try_exists(input).await.unwrap_or(false)
}

pub(super) async fn recipe_of(
    state: &SharedState,
    Downloadable { item, input }: &Downloadable,
    q: &DownloadQuery,
) -> Result<Recipe, Response> {
    let subtitles = subtitles_of(state, item, input).await;
    let (video, copy) = match q.size {
        Some(Size::Small) => (small::picture_of(state, input).await?, Some("")),
        None => (video_of(item, q.video.as_deref()).await, q.copy.as_deref()),
    };
    let footprint = match video {
        Video::Copy { .. } | Video::Small(_) => Footprint::LIGHT,
        Video::Reencode(_) => Footprint::decoding(item.video.as_ref()),
    };
    Ok(Recipe {
        input: input.into(),
        video,
        audio: download_audio_args(
            &kept_tracks(&item.audio_tracks, q.audio.as_deref()),
            item.audio.as_ref().map(|a| a.codec.as_str()),
            copy,
        ),
        subtitles,
        duration_ms: item.duration_ms,
        footprint,
    })
}

async fn subtitles_of(state: &SharedState, item: &MediaItem, input: &str) -> Vec<Subtitle> {
    let mut subtitles = own_text_streams(item);
    subtitles.extend(every_beside(state, input).await);
    subtitles
}

fn own_text_streams(item: &MediaItem) -> Vec<Subtitle> {
    item.subtitles
        .iter()
        .enumerate()
        .filter(|(_, track)| is_text_codec(&track.codec))
        .map(|(index, _)| Subtitle::Stream(index))
        .collect()
}

#[tracing::instrument(level = "trace", skip_all)]
async fn video_of(item: &MediaItem, decodes: Option<&str>) -> Video {
    let codec = item.video.as_ref().map(|v| v.codec.as_str());
    if copies(decodes, codec) {
        return Video::Copy {
            hevc: codec == Some("hevc"),
        };
    }
    let source = item
        .video
        .as_ref()
        .and_then(|v| Some((v.width?, v.height?)));
    let pipeline = tokio::task::spawn_blocking(move || Pipeline::choose(source, None))
        .await
        .unwrap_or_else(|_| Pipeline::choose(source, None));
    Video::Reencode(pipeline)
}

fn copies(decodes: Option<&str>, codec: Option<&str>) -> bool {
    match (decodes, codec) {
        (None, _) => true,
        (Some(set), Some(codec)) => set.split(',').any(|c| c.trim().eq_ignore_ascii_case(codec)),
        (Some(_), None) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_client_that_names_no_codecs_keeps_the_source_picture() {
        assert!(copies(None, Some("hevc")));
        assert!(copies(None, None));
    }

    #[test]
    fn a_client_that_decodes_the_source_codec_keeps_its_picture() {
        assert!(copies(Some("h264, HEVC"), Some("hevc")));
    }

    #[test]
    fn a_picture_the_client_cannot_decode_or_nobody_probed_is_re_encoded() {
        assert!(!copies(Some("h264"), Some("hevc")));
        assert!(!copies(Some("h264"), None));
    }
}
