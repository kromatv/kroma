//! The Emby importer. It answers the core's `importer` point by reading an Emby
//! server with the Jellyfin importer's Emby dialect: the same calls under Emby's
//! paths and authorization scheme.

use kroma::prelude::*;

/// The `importer` point as this module answers it for an Emby server, over the
/// Jellyfin importer's own tables.
pub struct EmbyImport;

impl Module for EmbyImport {
    fn points(&self) -> Router {
        kroma_import_jellyfin::routes_for(&kroma_import_jellyfin::EMBY)
    }

    fn migrations(&self) -> &'static str {
        kroma_import_jellyfin::MIGRATIONS
    }
}

#[cfg(test)]
mod tests {
    use kroma::axum::body::{to_bytes, Body};
    use kroma::axum::http::{header, Request};
    use kroma::serde_json::{json, Value};
    use kroma::testing::{ctx, StubHost};
    use tower::ServiceExt;

    use super::*;

    #[test]
    fn the_host_starts_this_module_with_the_importer_s_own_tables() {
        let migrations = EmbyImport.migrations();

        assert_eq!(migrations, kroma_import_jellyfin::MIGRATIONS);
    }

    #[tokio::test]
    async fn the_routes_refuse_an_address_that_is_not_a_web_one_before_calling_any_server() {
        let host = ctx(StubHost::with_db("import-emby"));
        let app = EmbyImport.points().with_state(host.into());
        let ask = json!({ "fields": { "url": "ftp://nas.local", "username": "sam" } });
        let request = Request::post("/_port/importer/connect")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(ask.to_string()))
            .unwrap();

        let response = app.oneshot(request).await.unwrap();

        let body = to_bytes(response.into_body(), 1 << 16).await.unwrap();
        let answer: Value = kroma::serde_json::from_slice(&body).unwrap();
        assert_eq!(
            answer,
            json!({ "Ok": { "status": "refused", "reason": "unreachable" } })
        );
    }
}
