//! Proc-macros behind the `kroma` crate, which re-exports them.

use proc_macro::TokenStream;

mod field;
mod points;

/// One top-level string of the module's `module.json`, as a literal a `const`
/// can hold: `module_field!(version)`. The crate rebuilds when the file changes.
#[proc_macro]
pub fn module_field(input: TokenStream) -> TokenStream {
    field::expansion(
        std::env::var("CARGO_MANIFEST_DIR").ok(),
        input.to_string().trim(),
    )
    .parse()
    .expect("module_field!(): generated a valid const expression")
}

/// The typed contract of every point a definer's `points/<definer>.json`
/// declares: `contract!("tv.kroma.torrents")`. The file is read from the
/// crate's `points/`, then from the module root's, and the crate rebuilds when
/// it changes. Each point becomes a module holding its wire types, a
/// `Provider` trait, `provide` and a `Peer` client.
#[proc_macro]
pub fn contract(input: TokenStream) -> TokenStream {
    points::expansion_at(std::env::var("CARGO_MANIFEST_DIR").ok(), &input.to_string())
        .parse()
        .expect("contract!(): generated valid items")
}
