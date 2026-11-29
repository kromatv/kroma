use serde::{Deserialize, Serialize};

/// What TMDB says about a title that only the recommender reads. Kept in the
/// database blob and never sent to a client.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct TasteFacts {
    /// TMDB's thematic tags, in its order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub keywords: Vec<String>,
    /// The TMDB collection a film belongs to, the saga it is part of.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub collection: Option<u64>,
    /// How many votes the TMDB rating averages. `None` until TMDB was asked.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub votes: Option<u32>,
    /// The TMDB ids TMDB recommends beside this title, the closest first.
    #[serde(rename = "alsoLiked", default, skip_serializing_if = "Vec::is_empty")]
    pub also_liked: Vec<u64>,
}

impl TasteFacts {
    /// Whether TMDB was never asked for them.
    pub fn is_unasked(&self) -> bool {
        self.votes.is_none()
    }
}
