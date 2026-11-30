//! Proc-macros behind the `kroma` crate, which re-exports them.

use proc_macro::TokenStream;

mod field;
mod test;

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

/// `#[kroma::test]`: an async test on the runtime the `kroma` crate re-exports,
/// so a module needs no `tokio` of its own. It takes `#[tokio::test]`'s
/// arguments.
#[proc_macro_attribute]
pub fn test(args: TokenStream, item: TokenStream) -> TokenStream {
    let mut expanded: TokenStream = test::attribute(&args.to_string())
        .parse()
        .expect("#[kroma::test]: generated a valid attribute");
    expanded.extend(item);
    expanded
}
