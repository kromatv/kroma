//! The web client's page, holding what it first draws for a visitor with no
//! account.

use std::path::Path;

use axum::extract::Request;
use axum::http::Method;
use axum::response::{Html, IntoResponse, Response};

use crate::services::splash::glimpse;
use crate::state::SharedState;

const FIRST_PAGES: [&str; 2] = ["/", "/login"];

const LEFT_TO_FILL: &str = r#"<meta name="opening" content="">"#;

/// Whether `asked` is for a page that opens on the sign-in screen when the
/// visitor has no account.
pub(super) fn may_open_on_sign_in(asked: &Request) -> bool {
    asked.method() == Method::GET && FIRST_PAGES.contains(&asked.uri().path())
}

/// The page at `shell` with a small copy of the picture behind the sign-in
/// screen written in it, so a visitor far away sees it as soon as the page is
/// there. `None` before the first copy is made, and for a build that leaves no
/// place for it: the file on disk answers then.
pub(super) async fn page(state: &SharedState, shell: &Path) -> Option<Response> {
    let glimpse = glimpse::at_hand(state)?;
    let page = tokio::fs::read_to_string(shell).await.ok()?;
    let (before, after) = page.split_once(LEFT_TO_FILL)?;
    let filled = format!(
        r#"{before}<meta name="opening" content="{}" data-draw="{}">{after}"#,
        glimpse.picture, glimpse.draw
    );
    Some(Html(filled).into_response())
}
