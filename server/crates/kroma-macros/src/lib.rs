//! Proc-macros behind the `kroma` crate, which re-exports them.

use proc_macro::TokenStream;

mod field;
mod points;
mod routes;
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

/// A `GET` route: `#[kroma::get("/notes/{item}")]` on an `async fn` taking
/// `Ctx`, `User` and its path parameters by name, as plain typed arguments.
/// `requires = "settings.manage"` answers `403` to an account without that
/// permission before the handler runs. `routes![..]` mounts it, and its module's
/// generated client calls it.
#[proc_macro_attribute]
pub fn get(attr: TokenStream, item: TokenStream) -> TokenStream {
    routes::route("GET", attr.into(), item.into()).into()
}

/// A `POST` route, as [`get`] with one more argument: the JSON body.
#[proc_macro_attribute]
pub fn post(attr: TokenStream, item: TokenStream) -> TokenStream {
    routes::route("POST", attr.into(), item.into()).into()
}

/// A `PUT` route, as [`post`].
#[proc_macro_attribute]
pub fn put(attr: TokenStream, item: TokenStream) -> TokenStream {
    routes::route("PUT", attr.into(), item.into()).into()
}

/// A `DELETE` route, as [`get`]: it takes no body.
#[proc_macro_attribute]
pub fn delete(attr: TokenStream, item: TokenStream) -> TokenStream {
    routes::route("DELETE", attr.into(), item.into()).into()
}

/// The `Routes` a module serves, from its attributed handlers:
/// `routes![list, add, notes::remove]`.
#[proc_macro]
pub fn routes(input: TokenStream) -> TokenStream {
    routes::collect(input.into()).into()
}

/// A type a route takes or answers: `Serialize`, `Deserialize` and `Wire`, its
/// fields in camelCase. A struct also derives `Default`, and a field missing
/// from what it reads takes its default.
#[proc_macro_attribute]
pub fn dto(attr: TokenStream, item: TokenStream) -> TokenStream {
    routes::dto(attr.into(), item.into()).into()
}

/// The JSON Schema of a type that keeps its own serde derives, read from its
/// `rename_all`, `rename`, `skip` and `transparent` attributes.
#[proc_macro_derive(Wire, attributes(serde))]
pub fn derive_wire(input: TokenStream) -> TokenStream {
    routes::wire(input.into()).into()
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
