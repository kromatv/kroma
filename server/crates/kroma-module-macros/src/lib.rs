//! Proc-macros for KROMA modules, which find a module's files by convention: the
//! module root is the parent of the server crate. [`embedded_locales!`] finds its
//! `locales/<code>.json`, or the files of its `locales/<code>/` folders, and
//! [`migrations!`] its `migrations/` folder.

use proc_macro::TokenStream;

mod locales;
mod migrations;
#[cfg(test)]
mod test_support;

/// Builds the catalog list for a module server crate, as `&[(code, json)]`
/// ready for `kroma_module_sdk::i18n::engine`: every `locales/<code>.json`
/// beside its `module.json`, or, where the module keeps one folder per
/// language, every `.json` file under each `locales/<code>/`, one pair per
/// file. The engine merges the pairs of one code. Takes no arguments, and a
/// module with no `locales/` gets an empty slice.
#[proc_macro]
pub fn embedded_locales(_input: TokenStream) -> TokenStream {
    generated(&locales::expansion(crate_dir()))
}

/// Builds a module's schema from its `migrations/` folder, beside its
/// `module.json`: `0001_<name>.sql` is the baseline and every later file a
/// step, numbered one after another. A file `migrations.lock` names fails the
/// compile once its bytes change. Takes the SDK's `$crate`, which
/// `kroma_module_sdk::migrations!()` passes.
#[proc_macro]
pub fn migrations(krate: TokenStream) -> TokenStream {
    let block = migrations::expansion(crate_dir()).map(|body| migrations::block(krate, &body));
    block.unwrap_or_else(|message| generated(&compile_error(&message)))
}

fn crate_dir() -> Option<String> {
    std::env::var("CARGO_MANIFEST_DIR").ok()
}

pub(crate) fn generated(code: &str) -> TokenStream {
    code.parse()
        .expect("a kroma module macro generated valid Rust")
}

pub(crate) fn compile_error(message: &str) -> String {
    format!("compile_error!({message:?})")
}
