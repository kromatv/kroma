use proc_macro2::TokenStream;
use quote::quote;
use syn::ext::IdentExt;
use syn::{Data, DataEnum, DeriveInput, Fields, FieldsNamed, Ident};

use super::serde_attrs::{SerdeAttrs, serde_attrs};

pub(super) fn expand(input: TokenStream) -> syn::Result<TokenStream> {
    let input: DeriveInput = syn::parse2(input)?;
    if !input.generics.params.is_empty() {
        return Err(syn::Error::new_spanned(
            &input.generics,
            "`Wire` is derived for a type without generic parameters",
        ));
    }
    let container = serde_attrs(&input.attrs)?;
    let name = &input.ident;
    let body = match &input.data {
        Data::Struct(data) => match &data.fields {
            Fields::Named(fields) if container.transparent && fields.named.len() == 1 => {
                newtype(&fields.named[0].ty)
            }
            Fields::Named(fields) => named(name, described_fields(fields, &container)?),
            Fields::Unnamed(fields) if fields.unnamed.len() == 1 => newtype(&fields.unnamed[0].ty),
            _ => return Err(refusal(name)),
        },
        Data::Enum(data) => named(name, described_variants(name, data, &container)?),
        Data::Union(_) => return Err(refusal(name)),
    };
    Ok(quote! {
        impl ::kroma::Wire for #name {
            #body
        }
    })
}

fn refusal(name: &Ident) -> syn::Error {
    syn::Error::new_spanned(
        name,
        "`Wire` is derived for a struct with named fields, a newtype, or an enum of unit variants",
    )
}

fn named(name: &Ident, describe: TokenStream) -> TokenStream {
    let label = name.to_string();
    quote! {
        fn schema(types: &mut ::kroma::Types) -> ::kroma::serde_json::Value {
            types.named(#label, ::core::any::type_name::<Self>(), #describe)
        }
    }
}

fn newtype(inner: &syn::Type) -> TokenStream {
    quote! {
        const OPTIONAL: bool = <#inner as ::kroma::Wire>::OPTIONAL;

        fn schema(types: &mut ::kroma::Types) -> ::kroma::serde_json::Value {
            <#inner as ::kroma::Wire>::schema(types)
        }
    }
}

fn described_fields(fields: &FieldsNamed, container: &SerdeAttrs) -> syn::Result<TokenStream> {
    let mut described = Vec::new();
    for field in &fields.named {
        let attrs = serde_attrs(&field.attrs)?;
        if attrs.flattened {
            return Err(syn::Error::new_spanned(
                field,
                "`Wire` does not describe a flattened field",
            ));
        }
        if attrs.skipped {
            continue;
        }
        let ident = field
            .ident
            .as_ref()
            .map(|i| i.unraw().to_string())
            .unwrap_or_default();
        let wire_name = attrs
            .rename
            .clone()
            .unwrap_or_else(|| match container.rename_all {
                Some(rule) => rule.field(&ident),
                None => ident.clone(),
            });
        let ty = &field.ty;
        let helper = if attrs.skippable {
            quote!(skippable)
        } else {
            quote!(field)
        };
        described.push(quote! { ::kroma::__private::#helper::<#ty>(types, #wire_name) });
    }
    if described.is_empty() {
        return Ok(quote! { |_| ::kroma::__private::object(::std::vec::Vec::new()) });
    }
    Ok(quote! { |types| ::kroma::__private::object(::std::vec![#(#described),*]) })
}

fn described_variants(
    name: &Ident,
    data: &DataEnum,
    container: &SerdeAttrs,
) -> syn::Result<TokenStream> {
    let mut names = Vec::new();
    for variant in &data.variants {
        if !matches!(variant.fields, Fields::Unit) {
            return Err(refusal(name));
        }
        let attrs = serde_attrs(&variant.attrs)?;
        if !attrs.skipped {
            let rust = variant.ident.to_string();
            names.push(
                attrs
                    .rename
                    .clone()
                    .unwrap_or_else(|| match container.rename_all {
                        Some(rule) => rule.variant(&rust),
                        None => rust.clone(),
                    }),
            );
        }
    }
    Ok(quote! { |_| ::kroma::__private::one_of(&[#(#names),*]) })
}
