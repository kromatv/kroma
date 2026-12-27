use proc_macro2::TokenStream;
use quote::quote;
use syn::parse::Parser;
use syn::punctuated::Punctuated;
use syn::{Path, Token};

use super::args::hidden;

pub(super) fn expand(input: TokenStream) -> syn::Result<TokenStream> {
    let handlers = Punctuated::<Path, Token![,]>::parse_terminated.parse2(input)?;
    let routes = handlers.into_iter().map(|mut handler| {
        let last = handler.segments.last_mut().expect("a path has a segment");
        last.ident = hidden(&last.ident.to_string(), last.ident.span());
        quote! { .with(#handler()) }
    });
    Ok(quote! { ::kroma::Routes::new() #(#routes)* })
}
