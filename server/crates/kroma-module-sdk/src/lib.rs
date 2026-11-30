//! The KROMA module SDK: the ONE crate a server module depends on.
//!
//! A module must not depend on `kroma-engine`, `kroma-db`, `kroma-domain`,
//! `kroma-sqlite`, `kroma-module-wire`, `kroma-http` or `kroma-i18n` directly.

pub use kroma_module_manifest::*;

#[doc(hidden)]
pub use kroma_module_macros::embedded_module as __embedded_module;

/// `embedded_module!()` builds a module's `MODULE` const by discovering its
/// `module.json` + `icon.<ext>` at compile time. Write
/// `pub const MODULE: EmbeddedModule = kroma_module_sdk::embedded_module!();`.
/// Under the `testing` feature it also links the hook that holds the crate's
/// tests to that manifest (see [`testing`]).
#[macro_export]
macro_rules! embedded_module {
    () => {{
        $crate::__link_test_hook!();
        $crate::__embedded_module!()
    }};
}

#[cfg(feature = "testing")]
#[doc(hidden)]
#[macro_export]
macro_rules! __link_test_hook {
    () => {
        #[used]
        static LINKED_TEST_HOOK: fn() = $crate::testing::hook::hold_this_test_binary_to_its_module;
    };
}

#[cfg(not(feature = "testing"))]
#[doc(hidden)]
#[macro_export]
macro_rules! __link_test_hook {
    () => {};
}

/// `embedded_locales!()` collects a module's catalogs at compile time into the
/// `&[(code, json)]` [`i18n::engine`] takes: its `locales/<code>.json`, or the
/// `locales/<code>/<namespace>.json` files of a module that keeps one folder
/// per language. Write
/// `const LOCALES: &[(&str, &str)] = kroma_module_sdk::embedded_locales!();`.
pub use kroma_module_macros::embedded_locales;

#[doc(hidden)]
pub use kroma_module_macros::migrations as __migrations;

/// `migrations!()` builds a module's schema at compile time from the
/// `migrations/` folder beside its `module.json`: `0001_<name>.sql` creates the
/// database and every later file is a step, applied once. A file
/// `migrations.lock` names can no longer change: an edited one fails the
/// compile (`kroma check --fix` locks a new one). Write
/// `const SCHEMA: db::Migrations = kroma_module_sdk::migrations!();`, then
/// answer `migrations()` with `SCHEMA.baseline` and `steps()` with
/// `SCHEMA.steps`.
#[cfg(feature = "storage")]
#[macro_export]
macro_rules! migrations {
    () => {
        $crate::__migrations!($crate)
    };
}

/// Host contract: the `ServerModule` trait, `HostCtx`, the point resolvers and
/// the `service` helper, and the `async_trait` re-export module impls need.
pub mod host {
    pub use kroma_module_host::*;
}

/// The core's request and monitoring workflows, over [`host::HostStorage`]: the
/// same code the core runs. Behind the `requests` feature, which brings the core's
/// queries and shapes and no engine, so a component can hold it.
#[cfg(feature = "requests")]
pub mod requests {
    pub use kroma_requests::*;
}

/// What the host and a module exchange: the session user and its permissions,
/// notifications and their audience, metadata answers. Behind the `domain`
/// feature, the whole of `kroma-domain` on top, for a first-party module that
/// reads the core's own shapes.
pub mod domain {
    #[cfg(feature = "domain")]
    pub use kroma_domain::*;
    // Only where `kroma-domain` is absent: it re-exports the wire types itself, and
    // a second glob over the same names resolves through neither.
    #[cfg(not(feature = "domain"))]
    pub use kroma_module_wire::*;
}

/// Reading and re-encoding one media input. Behind the `transcode` feature,
/// which brings no database and no catalog with it: an input is a local file,
/// and a module tells the engine which directory it may write its sessions in.
#[cfg(feature = "transcode")]
pub mod media {
    pub use kroma_media::*;
}

/// The outbound HTTP client (`Fetch`, `Response`).
pub mod http {
    pub use kroma_http::*;
}

/// The catalogs a module ships in `locales/`, resolved by the same engine the
/// core resolves its own with, so a plural or a `{name}` behaves the same in a
/// module as it does on a screen.
pub mod i18n {
    pub use kroma_i18n::*;

    pub const FALLBACK_LOCALE: &str = "en";

    /// An engine over the catalogs [`crate::embedded_locales!`] found. A module
    /// that ships no English falls back to its first catalog instead; one that
    /// ships none at all is an error rather than an engine answering every key
    /// with itself.
    pub fn engine(catalogs: &[(&str, &str)]) -> Result<I18n, BuildError> {
        from_catalogs(FALLBACK_LOCALE, catalogs)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        const EN: &str = r#"{ "items": "{count} items", "items_one": "{count} item" }"#;
        const FR: &str = r#"{ "items": "{count} objets", "items_one": "{count} objet" }"#;
        const CATALOGS: &[(&str, &str)] = &[("en", EN), ("fr", FR)];

        #[test]
        fn a_count_picks_the_variant_the_readers_own_language_declares() {
            let i18n = engine(CATALOGS).expect("two catalogs");

            assert_eq!(i18n.t("fr", "items", &[("count", "0")]), "0 objet");
            assert_eq!(i18n.t("en", "items", &[("count", "0")]), "0 items");
            assert_eq!(i18n.t("fr", "items", &[("count", "2")]), "2 objets");
        }

        #[test]
        fn english_leads_whatever_order_the_catalogs_arrived_in() {
            let reversed: Vec<(&str, &str)> = CATALOGS.iter().rev().copied().collect();

            assert_eq!(engine(&reversed).unwrap().default_locale(), "en");
            assert_eq!(engine(CATALOGS).unwrap().default_locale(), "en");
        }

        #[test]
        fn a_module_with_no_english_resolves_against_the_catalog_it_does_ship() {
            let only_french = engine(&CATALOGS[1..]).expect("one catalog");

            assert_eq!(only_french.default_locale(), "fr");
            assert_eq!(only_french.t("en", "items", &[("count", "1")]), "1 objet");
            assert!(engine(&[]).is_err());
        }
    }
}

/// Direct SQLite access: the pool, the grant and a module's own migrations.
/// Behind the `storage` feature, which a module turns on when its `module.json`
/// declares `storage`; the pools themselves come from `host::HostStorage`, not
/// from here. Under `core`, every query the core makes of its own database as
/// well.
#[cfg(feature = "storage")]
pub mod db {
    #[cfg(feature = "core")]
    pub use kroma_db::*;
    pub use kroma_sqlite::{
        apply_migrations, init_scoped, migrate_store, open, open_with, Grant, Migrations, Pool,
        PoolInner, PooledConn, Run, Step,
    };
    #[cfg(all(any(test, feature = "testing"), not(feature = "core")))]
    pub use kroma_sqlite::testing;
    /// `temp_pool` stamps the core schema, for a grant test that has to run
    /// against the real tables rather than a copy of them.
    #[cfg(all(any(test, feature = "testing"), feature = "core"))]
    pub use kroma_db::testing;
}

/// Files a module downloads once and keeps, each pinned by the sha256 of its
/// bytes: model weights, a dataset, anything too large to ship in the bundle.
pub mod pinned;

/// Small shared primitives (`now_ms`, ...).
pub mod primitives {
    pub use kroma_primitives::*;
}

/// What a module's tests reach: `serve` / `blocking` stand a point's provider up
/// on a real socket for a test that drives both ends, and `TempDir` / `temp_dir`
/// are the self-deleting scratch dir. The `StubHost` double is
/// `host::testing::StubHost`, and a throwaway pool is `db::testing::temp_pool`.
///
/// Every test binary built with the feature holds its module's code to the
/// purposes its `module.json` declares ([`testing::DeclaredPurposes`]), and as a
/// WebAssembly component it reaches its host the way a running module does.
#[cfg(any(test, feature = "testing"))]
pub mod testing;
