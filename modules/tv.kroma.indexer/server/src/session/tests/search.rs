use super::fake_tracker::{FakeTracker, Pages};
use super::site::dune;
use crate::SearchOutcome;

fn searched(kind: &str, pages: Pages) -> SearchOutcome {
    let tracker = FakeTracker::serving(pages);
    let (session, _dir) = tracker.session(&format!(
        "search:\n  paths:\n    - {{path: /a, response: {{type: {kind}}}}}\n    - {{path: /b, method: post, response: {{type: {kind}}}}}\n  rows: {{selector: item}}\n  fields:\n    title: {{selector: title}}\n    guid: {{selector: guid}}\n"
    ));
    session.search(&dune(), &[])
}

const ITEM: &str = "<rss><item><title>Dune</title><guid>1</guid></item></rss>";
const TWO_ITEMS: &str = "<rss><item><title>Dune</title><guid>1</guid></item><item><title>Dune Two</title><guid>2</guid></item></rss>";

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_release_two_paths_answer_is_kept_once() {
    let outcome = searched("xml", &[("GET /a", ITEM), ("POST /b", TWO_ITEMS)]);

    let titles: Vec<_> = outcome.releases.iter().map(|r| r.title.as_str()).collect();
    assert_eq!(titles, ["Dune", "Dune Two"]);
    assert!(outcome.errors.is_empty(), "{:?}", outcome.errors);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_path_the_tracker_refuses_leaves_what_the_other_one_answered() {
    let outcome = searched(
        "xml",
        &[
            ("GET /a", r#"<error code="100" description="Bad key"/>"#),
            ("POST /b", ITEM),
        ],
    );

    assert_eq!(outcome.releases.len(), 1);
    assert_eq!(outcome.errors, ["Demo: tracker error 100: Bad key"]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn an_answer_that_does_not_parse_is_reported_as_one() {
    let outcome = searched("json", &[("GET /a", "{"), ("POST /b", "[]")]);

    assert!(outcome.releases.is_empty());
    assert_eq!(outcome.errors.len(), 1);
    assert!(
        outcome.errors[0].starts_with("Demo: parse: "),
        "{:?}",
        outcome.errors
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn an_answer_with_no_row_is_an_empty_result_and_no_error() {
    let outcome = searched(
        "xml",
        &[
            ("GET /a", r#"<rss><newznab:response total="0"/></rss>"#),
            ("POST /b", "<rss></rss>"),
        ],
    );

    assert!(outcome.releases.is_empty());
    assert!(outcome.errors.is_empty(), "{:?}", outcome.errors);
}
