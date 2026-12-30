use axum::response::Response;
use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::hls::{declares, Pipeline};
use kroma_media::offline::{Recipe, Subtitle, Video};
use kroma_media::VideoEngine;

use super::audio_args::{download_audio, kept_tracks};
use super::small;
use super::{DownloadQuery, Size};
use crate::api::stream::external_subtitles::every_beside;
use crate::api::stream::media_file::mounted_file;
use crate::api::visibility::{item_in_scope, Viewer};
use crate::infra::subtitles::text_tracks;
use crate::model::flags::Flag;
use crate::model::MediaItem;
use crate::services::{flags, video_engine};
use crate::state::SharedState;

pub(super) struct Downloadable {
    pub item: MediaItem,
    pub input: String,
    pub engine: VideoEngine,
    /// Whether a smaller download is made light at once, where that can be done.
    pub is_light: bool,
}

pub(super) async fn downloadable(
    state: &SharedState,
    viewer: &Viewer,
    id: String,
) -> Result<Downloadable, Response> {
    let item = item_in_scope(state, viewer, id).await?;
    let input = mounted_file(&item).await?.to_string();
    let engine = video_engine::given_to(state, &viewer.user);
    let is_light = flags::is_on(state, Flag::LightDownloads, &viewer.user);
    Ok(Downloadable {
        item,
        input,
        engine,
        is_light,
    })
}

pub(super) async fn recipe_of(
    state: &SharedState,
    source: &Downloadable,
    q: &DownloadQuery,
) -> Result<Recipe, Response> {
    let item = &source.item;
    let subtitles = subtitles_of(state, item, &source.input).await;
    let (video, copy) = match q.size {
        Some(Size::Small) => (small::picture_of(state, source, q).await?, Some("")),
        None => (video_of(item, q.video.as_deref()).await, q.copy.as_deref()),
    };
    Ok(Recipe {
        input: source.input.as_str().into(),
        footprint: footprint_of(&video, item),
        video,
        audio: download_audio(
            &kept_tracks(&item.audio_tracks, q.audio.as_deref()),
            item.audio.as_ref().map(|a| a.codec.as_str()),
            copy,
        ),
        subtitles,
        duration_ms: item.duration_ms,
        engine: source.engine,
    })
}

fn footprint_of(video: &Video, item: &MediaItem) -> Footprint {
    match video {
        Video::Copy { .. } | Video::Small(_) => Footprint::LIGHT,
        Video::Reencode(_) | Video::Light(_) | Video::Shrunk(_) => {
            Footprint::decoding(item.video.as_ref())
        }
    }
}

async fn subtitles_of(state: &SharedState, item: &MediaItem, input: &str) -> Vec<Subtitle> {
    let mut subtitles = every_own(state, (item, input)).await;
    subtitles.extend(every_beside(state, input).await);
    subtitles
}

async fn every_own(state: &SharedState, (item, input): (&MediaItem, &str)) -> Vec<Subtitle> {
    let (tracks, input) = (item.subtitles.clone(), input.to_owned());
    let data_dir = state.config.data_dir.clone();
    let own = tokio::task::spawn_blocking(move || {
        text_tracks(&data_dir, &input, &tracks)
            .into_iter()
            .map(|(index, webvtt)| Subtitle::Stream {
                language: tracks.get(index).and_then(|track| track.language.clone()),
                index,
                webvtt,
            })
            .collect()
    });
    own.await.unwrap_or_default()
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
    Video::Reencode(Pipeline::choose_off_the_reactor(source, None).await)
}

fn copies(decodes: Option<&str>, codec: Option<&str>) -> bool {
    match (decodes, codec) {
        (None, _) => true,
        (Some(set), Some(codec)) => declares(set, codec),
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
