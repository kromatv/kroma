use axum::http::StatusCode;
use axum::response::Response;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::api::error::json_error;

/// What one search covers. `all` (the default) is the whole request; the others
/// narrow it to the one thing the admin pointed at, so a ten-season show is not
/// a hundred indexer round trips when only S03E07 is wanted.
#[derive(Debug, Default, Deserialize)]
pub struct ScopeParams {
    #[serde(default)]
    scope: Option<String>,
    #[serde(default)]
    season: Option<u32>,
    #[serde(default)]
    episode: Option<u32>,
}

impl ScopeParams {
    /// The scope as the `acquisition` point spells it. One that is narrowed but
    /// does not say to what is refused rather than widened.
    pub(super) fn ask(&self) -> Result<Value, Response> {
        match self.scope.as_deref().unwrap_or("all") {
            "all" => Ok(json!({ "kind": "all" })),
            "movie" => Ok(json!({ "kind": "movie" })),
            "season" => {
                let season = named(self.season, "a season scope needs a season")?;
                Ok(json!({ "kind": "season", "season": season }))
            }
            "episode" => {
                let season = named(self.season, "an episode scope needs a season")?;
                let episode = named(self.episode, "an episode scope needs an episode")?;
                Ok(json!({ "kind": "episode", "season": season, "episode": episode }))
            }
            other => Err(refused(&format!("unknown search scope {other:?}"))),
        }
    }
}

fn named(number: Option<u32>, missing: &str) -> Result<u32, Response> {
    number.ok_or_else(|| refused(missing))
}

fn refused(why: &str) -> Response {
    json_error(StatusCode::BAD_REQUEST, why)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn params(scope: Option<&str>, season: Option<u32>, episode: Option<u32>) -> ScopeParams {
        ScopeParams {
            scope: scope.map(str::to_string),
            season,
            episode,
        }
    }

    fn ok(scope: Option<&str>, season: Option<u32>, episode: Option<u32>) -> serde_json::Value {
        params(scope, season, episode).ask().expect("a valid scope")
    }

    #[test]
    fn an_absent_scope_is_the_whole_request() {
        assert_eq!(ok(None, None, None), json!({ "kind": "all" }));
        assert_eq!(ok(Some("all"), None, None), json!({ "kind": "all" }));
    }

    #[test]
    fn a_narrowed_scope_carries_its_numbers() {
        assert_eq!(ok(Some("movie"), None, None), json!({ "kind": "movie" }));
        assert_eq!(
            ok(Some("season"), Some(2), None),
            json!({ "kind": "season", "season": 2 })
        );
        assert_eq!(
            ok(Some("episode"), Some(2), Some(5)),
            json!({ "kind": "episode", "season": 2, "episode": 5 })
        );
    }

    #[test]
    fn a_stray_number_never_widens_or_narrows_the_wrong_scope() {
        assert_eq!(ok(Some("all"), Some(2), Some(5)), json!({ "kind": "all" }));
        assert_eq!(
            ok(Some("movie"), Some(2), Some(5)),
            json!({ "kind": "movie" })
        );
        assert_eq!(
            ok(Some("season"), Some(2), Some(5)),
            json!({ "kind": "season", "season": 2 })
        );
    }

    #[test]
    fn a_half_filled_narrowing_is_refused_rather_than_widened() {
        assert!(params(Some("season"), None, None).ask().is_err());
        assert!(params(Some("episode"), Some(2), None).ask().is_err());
        assert!(params(Some("episode"), None, Some(5)).ask().is_err());
    }

    #[test]
    fn an_unknown_scope_is_refused() {
        assert!(params(Some("sideways"), None, None).ask().is_err());
        assert!(params(Some(""), None, None).ask().is_err());
    }
}
