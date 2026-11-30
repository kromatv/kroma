use syn::meta::ParseNestedMeta;
use syn::{Attribute, LitStr, Token};

use super::case::Rename;

#[derive(Default)]
pub(super) struct SerdeAttrs {
    pub(super) rename_all: Option<Rename>,
    pub(super) rename: Option<String>,
    pub(super) transparent: bool,
    pub(super) skipped: bool,
    pub(super) skippable: bool,
    pub(super) flattened: bool,
}

pub(super) fn serde_attrs(attrs: &[Attribute]) -> syn::Result<SerdeAttrs> {
    let mut read = SerdeAttrs::default();
    for attr in attrs.iter().filter(|attr| attr.path().is_ident("serde")) {
        attr.parse_nested_meta(|meta| read.note(&meta))?;
    }
    Ok(read)
}

impl SerdeAttrs {
    fn note(&mut self, meta: &ParseNestedMeta) -> syn::Result<()> {
        let key = meta
            .path
            .get_ident()
            .map(ToString::to_string)
            .unwrap_or_default();
        match key.as_str() {
            "rename_all" => self.rename_all = rule_of(meta)?,
            "rename" => self.rename = string_of(meta)?,
            "transparent" => self.transparent = true,
            "skip" | "skip_serializing" => self.skipped = true,
            "skip_serializing_if" => {
                self.skippable = true;
                skip_value(meta)?;
            }
            "flatten" => self.flattened = true,
            _ => skip_value(meta)?,
        }
        Ok(())
    }
}

fn string_of(meta: &ParseNestedMeta) -> syn::Result<Option<String>> {
    if !meta.input.peek(Token![=]) {
        skip_value(meta)?;
        return Ok(None);
    }
    Ok(Some(meta.value()?.parse::<LitStr>()?.value()))
}

fn rule_of(meta: &ParseNestedMeta) -> syn::Result<Option<Rename>> {
    if !meta.input.peek(Token![=]) {
        skip_value(meta)?;
        return Ok(None);
    }
    let rule: LitStr = meta.value()?.parse()?;
    match Rename::parse(&rule.value()) {
        Some(rename) => Ok(Some(rename)),
        None => Err(syn::Error::new(
            rule.span(),
            "serde knows no such `rename_all` rule",
        )),
    }
}

fn skip_value(meta: &ParseNestedMeta) -> syn::Result<()> {
    if meta.input.peek(Token![=]) {
        meta.value()?.parse::<syn::Expr>()?;
    } else if meta.input.peek(syn::token::Paren) {
        meta.parse_nested_meta(|inner| skip_value(&inner))?;
    }
    Ok(())
}
