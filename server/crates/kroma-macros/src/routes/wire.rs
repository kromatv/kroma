use proc_macro2::TokenStream;
use quote::quote;
use syn::ext::IdentExt;
use syn::{
    Data, DataEnum, DeriveInput, Field, Fields, FieldsNamed, Generics, Ident, Type, Variant,
};

use super::case::Rename;
use super::serde_attrs::{SerdeAttrs, serde_attrs};

pub(super) fn expand(input: TokenStream) -> syn::Result<TokenStream> {
    let input: DeriveInput = syn::parse2(input)?;
    refuse_generics(&input.generics)?;
    let container = serde_attrs(&input.attrs)?;
    let body = body_of(&input, &container)?;
    let name = &input.ident;
    Ok(quote! {
        impl ::kroma::Wire for #name {
            #body
        }
    })
}

fn refuse_generics(generics: &Generics) -> syn::Result<()> {
    if generics.params.is_empty() {
        return Ok(());
    }
    Err(syn::Error::new_spanned(
        generics,
        "`Wire` is derived for a type without generic parameters",
    ))
}

fn body_of(input: &DeriveInput, container: &SerdeAttrs) -> syn::Result<TokenStream> {
    let name = &input.ident;
    match &input.data {
        Data::Struct(data) => struct_body(name, &data.fields, container),
        Data::Enum(data) => Ok(named(name, described_variants(name, data, container)?)),
        Data::Union(_) => Err(refusal(name)),
    }
}

fn struct_body(name: &Ident, fields: &Fields, container: &SerdeAttrs) -> syn::Result<TokenStream> {
    if let Some(inner) = newtype_of(fields, container) {
        return Ok(newtype(inner));
    }
    match fields {
        Fields::Named(fields) => Ok(named(name, described_fields(fields, container)?)),
        _ => Err(refusal(name)),
    }
}

fn newtype_of<'a>(fields: &'a Fields, container: &SerdeAttrs) -> Option<&'a Type> {
    let sole = match fields {
        Fields::Named(fields) if container.transparent => &fields.named,
        Fields::Unnamed(fields) => &fields.unnamed,
        _ => return None,
    };
    (sole.len() == 1).then(|| &sole[0].ty)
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

fn newtype(inner: &Type) -> TokenStream {
    quote! {
        const OPTIONAL: bool = <#inner as ::kroma::Wire>::OPTIONAL;

        fn schema(types: &mut ::kroma::Types) -> ::kroma::serde_json::Value {
            <#inner as ::kroma::Wire>::schema(types)
        }
    }
}

fn described_fields(fields: &FieldsNamed, container: &SerdeAttrs) -> syn::Result<TokenStream> {
    let described: Vec<TokenStream> = fields
        .named
        .iter()
        .filter_map(|field| described_field(field, container).transpose())
        .collect::<syn::Result<_>>()?;
    if described.is_empty() {
        return Ok(quote! { |_| ::kroma::__private::object(::std::vec::Vec::new()) });
    }
    Ok(quote! { |types| ::kroma::__private::object(::std::vec![#(#described),*]) })
}

fn described_field(field: &Field, container: &SerdeAttrs) -> syn::Result<Option<TokenStream>> {
    let attrs = serde_attrs(&field.attrs)?;
    if attrs.flattened {
        return Err(syn::Error::new_spanned(
            field,
            "`Wire` does not describe a flattened field",
        ));
    }
    if attrs.skipped {
        return Ok(None);
    }
    let rust = field
        .ident
        .as_ref()
        .map(|i| i.unraw().to_string())
        .unwrap_or_default();
    let wire_name = attrs
        .rename
        .unwrap_or_else(|| container.renamed(&rust, Rename::field));
    let ty = &field.ty;
    let helper = if attrs.skippable {
        quote!(skippable)
    } else {
        quote!(field)
    };
    Ok(Some(
        quote! { ::kroma::__private::#helper::<#ty>(types, #wire_name) },
    ))
}

fn described_variants(
    name: &Ident,
    data: &DataEnum,
    container: &SerdeAttrs,
) -> syn::Result<TokenStream> {
    let names: Vec<String> = data
        .variants
        .iter()
        .filter_map(|variant| variant_name(name, variant, container).transpose())
        .collect::<syn::Result<_>>()?;
    Ok(quote! { |_| ::kroma::__private::one_of(&[#(#names),*]) })
}

fn variant_name(
    name: &Ident,
    variant: &Variant,
    container: &SerdeAttrs,
) -> syn::Result<Option<String>> {
    if !matches!(variant.fields, Fields::Unit) {
        return Err(refusal(name));
    }
    let attrs = serde_attrs(&variant.attrs)?;
    if attrs.skipped {
        return Ok(None);
    }
    let rust = variant.ident.to_string();
    Ok(Some(attrs.rename.unwrap_or_else(|| {
        container.renamed(&rust, Rename::variant)
    })))
}
