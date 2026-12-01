//! `/indexers`: the configured indexers of both kinds, engine endpoints and
//! native `builtin` Cardigann definitions, a test call, and the definition
//! catalog to browse. Every route needs `settings.manage`. Secrets (api key,
//! per-indexer passwords) are write-only and never leave the server.

mod create;
mod definitions;
mod indexers;
mod test_call;
mod update;

#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;

use kroma::prelude::*;

const NOT_FOUND: &str = "error.indexerNotFound";

pub fn routes() -> Routes {
    routes![
        indexers::indexers,
        create::add_indexer,
        update::update_indexer,
        indexers::remove_indexer,
        test_call::test_indexer,
        definitions::definitions,
        definitions::definition,
    ]
}
