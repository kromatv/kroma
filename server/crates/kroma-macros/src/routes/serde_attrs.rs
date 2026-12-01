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
    pub(super) fn renamed(&self, rust: &str, rule: fn(Rename, &str) -> String) -> String {
        self.rename_all
            .map_or_else(|| rust.to_string(), |rename| rule(rename, rust))
    }

    fn note(&mut self, meta: &ParseNestedMeta) -> syn::Result<()> {
        match key_of(meta).as_str() {
            "rename_all" => self.rename_all = rule_of(meta)?,
            "rename" => self.rename = string_of(meta)?,
            key => return self.flag(key, meta),
        }
        Ok(())
    }

    fn flag(&mut self, key: &str, meta: &ParseNestedMeta) -> syn::Result<()> {
        let flag = match key {
            "transparent" => &mut self.transparent,
            "skip" | "skip_serializing" => &mut self.skipped,
            "flatten" => &mut self.flattened,
            "skip_serializing_if" => {
                self.skippable = true;
                return skip_value(meta);
            }
            _ => return skip_value(meta),
        };
        *flag = true;
        Ok(())
    }
}

fn key_of(meta: &ParseNestedMeta) -> String {
    meta.path
        .get_ident()
        .map(ToString::to_string)
        .unwrap_or_default()
}

fn literal_of(meta: &ParseNestedMeta) -> syn::Result<Option<LitStr>> {
    if !meta.input.peek(Token![=]) {
        skip_value(meta)?;
        return Ok(None);
    }
    meta.value()?.parse().map(Some)
}

fn string_of(meta: &ParseNestedMeta) -> syn::Result<Option<String>> {
    Ok(literal_of(meta)?.map(|literal| literal.value()))
}

fn rule_of(meta: &ParseNestedMeta) -> syn::Result<Option<Rename>> {
    literal_of(meta)?.as_ref().map(known_rule).transpose()
}

fn known_rule(rule: &LitStr) -> syn::Result<Rename> {
    Rename::parse(&rule.value())
        .ok_or_else(|| syn::Error::new(rule.span(), "serde knows no such `rename_all` rule"))
}

fn skip_value(meta: &ParseNestedMeta) -> syn::Result<()> {
    if meta.input.peek(Token![=]) {
        meta.value()?.parse::<syn::Expr>()?;
    } else if meta.input.peek(syn::token::Paren) {
        meta.parse_nested_meta(|inner| skip_value(&inner))?;
    }
    Ok(())
}
