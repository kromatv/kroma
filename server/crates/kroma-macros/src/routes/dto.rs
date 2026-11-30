use proc_macro2::TokenStream;
use quote::quote;
use syn::punctuated::Punctuated;
use syn::{Attribute, Data, DeriveInput, Path, Token};

pub(super) fn expand(attr: TokenStream, item: TokenStream) -> syn::Result<TokenStream> {
    if !attr.is_empty() {
        return Err(syn::Error::new_spanned(
            attr,
            "`#[kroma::dto]` takes no arguments",
        ));
    }
    let item: DeriveInput = syn::parse2(item)?;
    let derived = derived(&item.attrs)?;
    let is_struct = matches!(item.data, Data::Struct(_));
    let mut wanted = vec![
        ("Serialize", quote!(::kroma::serde::Serialize)),
        ("Deserialize", quote!(::kroma::serde::Deserialize)),
        ("Wire", quote!(::kroma::Wire)),
    ];
    if is_struct {
        wanted.push(("Default", quote!(::core::default::Default)));
    }
    let derives = wanted
        .into_iter()
        .filter(|(name, _)| !derived.iter().any(|known| known == name))
        .map(|(_, path)| path);
    let default = is_struct.then(|| quote!(, default));
    Ok(quote! {
        #[derive(#(#derives),*)]
        #[serde(crate = "::kroma::serde", rename_all = "camelCase" #default)]
        #item
    })
}

fn derived(attrs: &[Attribute]) -> syn::Result<Vec<String>> {
    let mut names = Vec::new();
    for attr in attrs.iter().filter(|attr| attr.path().is_ident("derive")) {
        let paths = attr.parse_args_with(Punctuated::<Path, Token![,]>::parse_terminated)?;
        names.extend(
            paths
                .iter()
                .filter_map(|path| path.segments.last())
                .map(|segment| segment.ident.to_string()),
        );
    }
    Ok(names)
}
