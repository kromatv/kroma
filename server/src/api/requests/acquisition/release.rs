use serde::Deserialize;
use serde_json::Value;

/// One release of a search view, as far as the core reads it.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Release {
    pub(super) guid: String,
    pub(super) indexer_id: String,
    #[serde(default)]
    pub(super) title: Option<String>,
    score: i64,
    #[serde(default)]
    grabbable: Option<bool>,
    #[serde(default)]
    rejected: Option<Value>,
}

impl Release {
    fn is_accepted(&self) -> bool {
        self.grabbable == Some(true) && self.rejected.is_none()
    }
}

/// The best scored release of `view` that can be grabbed and was not rejected.
/// One the core cannot read is passed over.
pub(super) fn best_release(view: &Value) -> Option<Release> {
    let releases = view.get("releases")?.as_array()?;
    releases
        .iter()
        .filter_map(|release| Release::deserialize(release).ok())
        .filter(Release::is_accepted)
        .max_by_key(|release| release.score)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn release(guid: &str, score: i64) -> Value {
        json!({ "guid": guid, "indexerId": "i", "title": guid, "score": score, "grabbable": true })
    }

    fn with(mut release: Value, key: &str, value: Value) -> Value {
        release[key] = value;
        release
    }

    fn picked(releases: &[Value]) -> Option<String> {
        best_release(&json!({ "releases": releases })).map(|release| release.guid)
    }

    #[test]
    fn the_highest_score_is_picked() {
        let releases = [release("low", 1), release("high", 9), release("middle", 5)];

        assert_eq!(picked(&releases).as_deref(), Some("high"));
    }

    #[test]
    fn a_rejected_release_is_passed_over_whatever_its_score() {
        let rejected = with(release("rejected", 99), "rejected", json!("too large"));
        let accepted = with(release("accepted", 1), "rejected", Value::Null);

        assert_eq!(picked(&[rejected, accepted]).as_deref(), Some("accepted"));
    }

    #[test]
    fn a_release_that_cannot_be_grabbed_is_passed_over() {
        let shown = with(release("shown", 99), "grabbable", json!(false));
        let unsaid = with(release("unsaid", 98), "grabbable", Value::Null);

        assert_eq!(
            picked(&[shown, unsaid, release("grabbable", 1)]).as_deref(),
            Some("grabbable")
        );
    }

    #[test]
    fn a_release_that_does_not_read_is_passed_over() {
        let unscored = with(release("unscored", 0), "score", json!("best"));
        let nowhere = with(release("nowhere", 9), "indexerId", Value::Null);

        assert_eq!(
            picked(&[unscored, nowhere, release("read", 1)]).as_deref(),
            Some("read")
        );
    }

    #[test]
    fn a_release_with_no_title_is_still_picked() {
        let untitled = with(release("untitled", 1), "title", Value::Null);

        let best = best_release(&json!({ "releases": [untitled] })).unwrap();

        assert_eq!(best.title, None);
    }

    #[test]
    fn a_view_with_no_releases_has_no_best_one() {
        assert_eq!(picked(&[]), None);
        assert_eq!(best_release(&json!({})), None);
        assert_eq!(best_release(&json!({ "releases": "none" })), None);
    }
}
