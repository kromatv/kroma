use std::collections::HashMap;

use kroma::domain::{Kind, MediaFile, MediaItem, Show};
use std::path::PathBuf;

use super::files::current_abs;
use super::naming::{self, NameContext};
use super::OrganizeInputs;

// Proper display title + year per show id, preferring the enriched TMDB
// metadata over the parsed folder name (so a rename produces "Breaking Bad",
// not "breaking bad").
pub(super) fn show_info(shows: &[Show]) -> HashMap<String, (String, Option<u32>)> {
    shows
        .iter()
        .map(|s| {
            let title = s
                .metadata
                .as_ref()
                .and_then(|m| m.title.clone())
                .filter(|t| !t.trim().is_empty())
                .unwrap_or_else(|| s.title.clone());
            let year = s.year.or_else(|| {
                s.metadata
                    .as_ref()
                    .and_then(|m| year_of(m.release_date.as_deref()))
            });
            (s.id.clone(), (title, year))
        })
        .collect()
}

fn year_of(date: Option<&str>) -> Option<u32> {
    date.and_then(|d| d.get(..4)).and_then(|y| y.parse().ok())
}

impl OrganizeInputs {
    // The path under its library folder and the display title of one file, or
    // `None` if it can't be placed (loose video, missing episode numbers...).
    pub(super) fn expected(&self, item: &MediaItem, file: &MediaFile) -> Option<(PathBuf, String)> {
        let abs = current_abs(file)?;
        let ext = abs.extension()?.to_str()?;
        let base = base_ctx(item, file, abs.file_stem()?.to_str()?);
        match item.kind {
            Kind::Movie | Kind::Video => Some(self.film(item, base, ext)),
            Kind::Episode => self.episode(item, base, ext),
        }
    }

    fn film(&self, item: &MediaItem, base: NameContext, ext: &str) -> (PathBuf, String) {
        let ctx = NameContext {
            title: movie_title(item),
            year: item.year,
            ..base
        };
        (self.tpl.movie_rel_path(&ctx, ext), ctx.title)
    }

    fn episode(&self, item: &MediaItem, base: NameContext, ext: &str) -> Option<(PathBuf, String)> {
        let (season, episode) = (item.season?, item.episode?);
        let (title, year) = self.show_of(item)?;
        let ctx = NameContext {
            title,
            year,
            season: Some(season),
            episode: Some(episode),
            episode_title: item.episode_title.clone(),
            ..base
        };
        let named = format!("{} S{season:02}E{episode:02}", ctx.title);
        Some((self.tpl.episode_rel_path(&ctx, ext), named))
    }

    // Proper show title + year from the enriched show, falling back to the
    // episode item's own parsed show title.
    fn show_of(&self, item: &MediaItem) -> Option<(String, Option<u32>)> {
        let enriched = item
            .show_id
            .as_ref()
            .and_then(|id| self.shows_by_id.get(id));
        match enriched {
            Some(show) => Some(show.clone()),
            None => Some((item.show_title.clone()?, item.year)),
        }
    }
}

// The ids, quality and MediaInfo fields films and episodes share: resolution,
// codec and streams from the probe, source, group and proper from the name the
// file has now.
fn base_ctx(item: &MediaItem, file: &MediaFile, stem: &str) -> NameContext {
    let (imdb_id, tmdb_id) = item_ids(item);
    NameContext {
        imdb_id,
        tmdb_id,
        ..quality_ctx(file, &kroma_scene::parse_release_name(stem))
    }
}

// Quality + MediaInfo naming context from a probed file, minus the
// title/year/season/ids the caller fills per kind.
fn quality_ctx(file: &MediaFile, parsed: &kroma_scene::ParsedRelease) -> NameContext {
    let width = file.video.as_ref().and_then(|v| v.width).map(|w| w as i64);
    let (_, _, source) = naming::quality_from_parsed(parsed);
    let hdr = file.video.as_ref().is_some_and(|v| v.hdr);
    let rep_audio = file.audio.as_ref().or_else(|| file.audio_tracks.first());
    NameContext {
        resolution: naming::resolution_from_width(width),
        codec: naming::codec_label(file.video.as_ref().map(|v| v.codec.as_str())),
        source,
        proper: parsed.proper,
        repack: parsed.repack,
        release_group: parsed.group.clone(),
        edition: file.edition.clone(),
        dynamic_range: naming::dynamic_range(hdr || parsed.hdr, parsed.dolby_vision),
        video_bit_depth: file.video.as_ref().and_then(|v| v.bit_depth),
        audio_codec: naming::audio_codec_label(rep_audio.map(|a| a.codec.as_str())),
        audio_channels: naming::audio_channels_label(rep_audio.and_then(|a| a.channels)),
        audio_languages: naming::lang_list(
            file.audio_tracks
                .iter()
                .filter_map(|a| a.language.as_deref()),
        ),
        subtitle_languages: naming::lang_list(
            file.subtitles.iter().filter_map(|s| s.language.as_deref()),
        ),
        ..Default::default()
    }
}

// IMDb + TMDB ids from the item's TMDB metadata, for `{ImdbId}` / `{TmdbId}`.
fn item_ids(item: &MediaItem) -> (Option<String>, Option<u64>) {
    match item.metadata.as_ref() {
        Some(m) => (m.imdb_id.clone(), Some(m.tmdb_id)),
        None => (None, None),
    }
}

// Prefer the localized TMDB title, then the parsed item title.
fn movie_title(item: &MediaItem) -> String {
    item.metadata
        .as_ref()
        .and_then(|m| m.title.clone())
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| item.title.clone())
}
