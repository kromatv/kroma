//! Optional movie/show metadata enrichment via TMDB, enabled by a key in
//! `KROMA_TMDB_API_KEY`; inert without one. Lookups go over the connections
//! [`kept`] holds once it is installed, and through `curl` otherwise.

mod answers;
mod cache;
mod client;
pub mod company_search;
mod find;
mod images;
pub mod kept;
pub mod person;
pub mod person_search;
mod search;
pub mod title_detail;
mod videos;

use kroma_requests::tmdb::{certifications, common};

const MOST_OFFERED: usize = 10;

pub use cache::Cache;
pub(crate) use client::country_of;
pub use client::{facts_by_id, lookup, lookup_all, lookup_all_by_id, Resolved, Target, TitleFacts};
pub(crate) use find::{find_id, Catalogue};
pub use images::{kept_title_images, Pictured, TitleImages, TmdbImage};
pub use kroma_requests::tmdb::{discover, season_episodes_multi, EpisodeArt, Reader, SeasonData};
pub(crate) use search::year_of;
pub use videos::{kept_title_videos, TitleVideos, VideosAsk};
