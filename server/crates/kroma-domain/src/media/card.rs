use serde::Serialize;

use super::{Kind, MediaItem, Show, ShowLanguages, TrackLanguages, VideoStream};
use crate::metadata::Metadata;

/// A title as a list draws it: what a grid sorts, filters and paints, without
/// the files, tracks, cast and crew only its own page reads.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaCard {
    pub id: String,
    pub title: String,
    pub kind: Kind,
    pub year: Option<u32>,
    pub duration_ms: Option<u64>,
    pub video: Option<VideoStream>,
    pub library: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub show_id: Option<String>,
    /// Boxed, as few of the cards held are of an episode.
    #[serde(flatten)]
    pub episode_of: Option<Box<EpisodeOf>>,
    pub added_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub metadata: Option<Metadata>,
    #[serde(flatten)]
    pub languages: TrackLanguages,
}

/// Which episode of which show the card of an episode is.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeOf {
    pub show_title: Option<String>,
    pub season: Option<u32>,
    pub episode: Option<u32>,
    pub episode_end: Option<u32>,
    pub episode_title: Option<String>,
}

/// A show as the Series grid draws it (`GET /api/shows?view=card`): its card,
/// and the languages its episodes are heard and read in.
#[derive(Debug, Clone, Serialize)]
pub struct ShowCard {
    #[serde(flatten)]
    pub show: Show,
    #[serde(flatten)]
    pub languages: ShowLanguages,
}

impl ShowCard {
    pub fn new(show: Show, languages: ShowLanguages) -> Self {
        Self {
            show: show_card(show),
            languages,
        }
    }
}

fn without_credits(mut metadata: Metadata) -> Metadata {
    metadata.cast.clear();
    metadata.crew.clear();
    metadata
}

/// A show as a list draws it (`GET /api/shows?view=card`): its own shape, without
/// the cast and crew only its page lists.
pub fn show_card(mut show: Show) -> Show {
    show.metadata = show.metadata.map(without_credits);
    show
}

impl From<MediaItem> for MediaCard {
    fn from(item: MediaItem) -> Self {
        let languages = TrackLanguages::of_item(&item);
        let metadata = item.metadata.map(without_credits);
        let episode_of = (item.kind == Kind::Episode).then_some(EpisodeOf {
            show_title: item.show_title,
            season: item.season,
            episode: item.episode,
            episode_end: item.episode_end,
            episode_title: item.episode_title,
        });
        Self {
            id: item.id,
            title: item.title,
            kind: item.kind,
            year: item.year,
            duration_ms: item.duration_ms,
            video: item.video,
            library: item.library,
            show_id: item.show_id,
            episode_of: episode_of.map(Box::new),
            added_at: item.added_at,
            metadata,
            languages,
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::*;

    fn enriched_movie() -> MediaItem {
        serde_json::from_value(json!({
            "id": "m1",
            "title": "Heat",
            "kind": "movie",
            "year": 1995,
            "durationMs": 10_200_000,
            "container": "mkv",
            "subtitles": [{ "index": 2, "codec": "subrip", "language": "fre" }],
            "library": "lib",
            "addedAt": "2026-10-31T10:00:00Z",
            "metadata": {
                "tmdbId": 949,
                "title": "Heat",
                "overview": "A heist.",
                "genres": ["Crime"],
                "posterUrl": "/api/images/a.webp",
                "cast": [{ "name": "Al Pacino", "character": "Vincent Hanna" }],
                "crew": [{ "name": "Michael Mann", "job": "Director" }],
                "tmdbUrl": "https://www.themoviedb.org/movie/949"
            },
            "files": []
        }))
        .unwrap()
    }

    #[test]
    fn a_show_card_keeps_its_shape_without_credits() {
        let show: Show = serde_json::from_value(json!({
            "id": "s1", "title": "Wire", "library": "lib", "seasonCount": 5,
            "episodeCount": 60, "addedAt": "t",
            "metadata": enriched_movie().metadata
        }))
        .unwrap();

        let card = serde_json::to_value(show_card(show)).unwrap();

        assert_eq!(card["seasonCount"], json!(5));
        assert_eq!(card["metadata"]["genres"], json!(["Crime"]));
        assert_eq!(card["metadata"].get("cast"), None);
        assert_eq!(card["metadata"].get("crew"), None);
    }

    #[test]
    fn a_show_card_adds_the_languages_its_episodes_have() {
        let show: Show = serde_json::from_value(json!({
            "id": "s1", "title": "Wire", "library": "lib", "seasonCount": 5,
            "episodeCount": 60, "addedAt": "t",
            "metadata": enriched_movie().metadata
        }))
        .unwrap();
        let languages = ShowLanguages::of_episodes([TrackLanguages {
            audio: vec!["eng".into()],
            subtitles: vec!["fre".into()],
        }]);

        let card = serde_json::to_value(ShowCard::new(show, languages)).unwrap();

        assert_eq!(card["seasonCount"], json!(5));
        assert_eq!(card["audioLanguages"], json!(["eng"]));
        assert_eq!(card["subtitleLanguages"], json!(["fre"]));
        assert_eq!(card["episodeLanguages"][0]["audioLanguages"], json!(["eng"]));
        assert_eq!(card["metadata"].get("cast"), None);
    }

    #[test]
    fn a_movie_card_names_the_languages_its_files_are_heard_and_read_in() {
        let card = serde_json::to_value(MediaCard::from(enriched_movie())).unwrap();

        assert_eq!(card["audioLanguages"], json!([]));
        assert_eq!(card["subtitleLanguages"], json!(["fre"]));
    }

    #[test]
    fn an_episode_card_names_the_show_its_poster_opens_and_which_episode_it_is() {
        let item = MediaItem {
            kind: Kind::Episode,
            show_id: Some("s1".into()),
            show_title: Some("Wire".into()),
            season: Some(1),
            episode: Some(2),
            episode_title: Some("The Detail".into()),
            ..enriched_movie()
        };

        let card = serde_json::to_value(MediaCard::from(item)).unwrap();

        assert_eq!(card["showId"], json!("s1"));
        assert_eq!(card["showTitle"], json!("Wire"));
        assert_eq!((&card["season"], &card["episode"]), (&json!(1), &json!(2)));
        assert_eq!(card["episodeTitle"], json!("The Detail"));
    }

    #[test]
    fn a_card_keeps_what_a_grid_draws_and_drops_what_only_the_title_page_reads() {
        let item = enriched_movie();

        let card = serde_json::to_value(MediaCard::from(item)).unwrap();

        assert_eq!(card["title"], json!("Heat"));
        assert_eq!(card["metadata"]["genres"], json!(["Crime"]));
        assert_eq!(card["metadata"]["posterUrl"], json!("/api/images/a.webp"));
        for gone in ["files", "subtitles", "audioTracks", "container", "relPath", "showId", "season"] {
            assert_eq!(card.get(gone), None, "{gone}");
        }
        for gone in ["cast", "crew"] {
            assert_eq!(card["metadata"].get(gone), None::<&Value>, "{gone}");
        }
    }
}
