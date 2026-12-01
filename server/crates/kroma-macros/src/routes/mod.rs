mod args;
mod case;
mod collect;
mod dto;
mod input;
mod path;
mod route;
mod serde_attrs;
mod wire;

use proc_macro2::TokenStream;

pub(crate) fn route(method: &'static str, attr: TokenStream, item: TokenStream) -> TokenStream {
    route::expand(method, attr, item).unwrap_or_else(syn::Error::into_compile_error)
}

pub(crate) fn collect(input: TokenStream) -> TokenStream {
    collect::expand(input).unwrap_or_else(syn::Error::into_compile_error)
}

pub(crate) fn dto(attr: TokenStream, item: TokenStream) -> TokenStream {
    dto::expand(attr, item).unwrap_or_else(syn::Error::into_compile_error)
}

pub(crate) fn wire(input: TokenStream) -> TokenStream {
    wire::expand(input).unwrap_or_else(syn::Error::into_compile_error)
}

#[cfg(test)]
mod tests;
