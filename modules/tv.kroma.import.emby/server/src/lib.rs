//! The Emby importer. It answers the core's `importer` point by reading an Emby
//! server with the Jellyfin importer's Emby dialect: the same calls under Emby's
//! paths and authorization scheme.

use kroma::points::importer;
use kroma::prelude::*;
use kroma_import_jellyfin::{Reader, EMBY};

/// The `importer` point as this module answers it for an Emby server, over the
/// Jellyfin importer's own tables.
pub struct EmbyImport;

impl Module for EmbyImport {
    fn points(&self) -> Router {
        importer::provide(Reader::new(&EMBY))
    }

    fn migrations(&self) -> &'static str {
        kroma_import_jellyfin::MIGRATIONS
    }
}

#[cfg(test)]
mod tests {
    use kroma::serde_json::{json, Value};
    use kroma::testing::TestApp;

    use super::*;

    #[test]
    fn the_host_starts_this_module_with_the_importer_s_own_tables() {
        let migrations = EmbyImport.migrations();

        assert_eq!(migrations, kroma_import_jellyfin::MIGRATIONS);
    }

    #[kroma::test]
    async fn the_routes_refuse_an_address_that_is_not_a_web_one_before_calling_any_server() {
        let app = TestApp::new(EmbyImport);
        let ask = json!({ "fields": { "url": "ftp://nas.local", "username": "sam" } });

        let answer: Value = app.post("/_port/importer/connect", ask).await.json();

        assert_eq!(
            answer,
            json!({ "Ok": { "status": "refused", "reason": "unreachable" } })
        );
    }
}
