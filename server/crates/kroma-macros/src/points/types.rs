use super::names::{bare, pascal, snake};
use super::shapes::{Field, Omit, Shape, TypeDef, Variant, VariantBody};

const SERDE: &str = "::kroma::serde::Serialize, ::kroma::serde::Deserialize";

#[derive(Clone, Copy, PartialEq, Eq)]
enum Holder {
    Struct,
    Variant,
}

pub(super) fn emit(def: &TypeDef) -> String {
    let doc = doc_attr(def.doc.as_deref(), "");
    match &def.shape {
        Shape::Struct(fields) => doc + &structure(&def.name, fields),
        Shape::Enum { values, other } => doc + &string_enum(&def.name, values, other),
        Shape::Union {
            variants,
            tag,
            other,
        } => doc + &union(&def.name, variants, (tag.as_deref(), other.as_deref())),
    }
}

fn structure(name: &str, fields: &[Field]) -> String {
    let secret = fields.iter().any(|f| f.secret);
    let debug = if secret { "" } else { "::core::fmt::Debug, " };
    let body: String = fields.iter().map(|f| field(f, Holder::Struct)).collect();
    let mut out = format!(
        "#[derive({debug}::core::clone::Clone, ::core::default::Default, \
         ::core::cmp::PartialEq, {SERDE})]\n\
         #[serde(crate = \"::kroma::serde\", default)]\n\
         pub struct {name} {{\n{body}}}\n"
    );
    if secret {
        out += &redacted_debug(name, fields);
    }
    out
}

fn field(field: &Field, holder: Holder) -> String {
    let ident = snake(&field.wire);
    let serde = serde_attrs(field, bare(&ident), holder);
    let visibility = match holder {
        Holder::Struct => "pub ",
        Holder::Variant => "",
    };
    let serde = match serde.is_empty() {
        true => String::new(),
        false => format!("    #[serde({})]\n", serde.join(", ")),
    };
    let docs = field_doc(field);
    let ty = field.ty.rust("");
    format!("{docs}{serde}    {visibility}{ident}: {ty},\n")
}

fn serde_attrs(field: &Field, ident: &str, holder: Holder) -> Vec<String> {
    let mut serde = Vec::new();
    if ident != field.wire {
        serde.push(format!("rename = {:?}", field.wire));
    }
    if holder == Holder::Variant {
        serde.push("default".to_owned());
    }
    if !field.ty.is_optional() {
        serde.push("deserialize_with = \"::kroma::point::wire::or_default\"".to_owned());
    }
    serde.extend(
        field
            .aliases
            .iter()
            .map(|alias| format!("alias = {alias:?}")),
    );
    let skip = match field.omit {
        Some(Omit::None) => "::core::option::Option::is_none",
        Some(Omit::Empty) => "::kroma::point::wire::is_empty",
        None => return serde,
    };
    serde.push(format!("skip_serializing_if = {skip:?}"));
    serde
}

fn field_doc(field: &Field) -> String {
    let deprecated = field.deprecated.as_deref().map(|why| match why {
        "" => "Deprecated.".to_owned(),
        why => format!("Deprecated: {why}"),
    });
    let text = [field.doc.clone(), deprecated]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
    match text.is_empty() {
        true => String::new(),
        false => doc_attr(Some(&text.join("\n\n")), "    "),
    }
}

fn redacted_debug(name: &str, fields: &[Field]) -> String {
    let entries: String = fields
        .iter()
        .map(|f| {
            let ident = snake(&f.wire);
            let value = if f.secret {
                "&\"[redacted]\"".to_owned()
            } else {
                format!("&self.{ident}")
            };
            format!(".field({:?}, {value})", bare(&ident))
        })
        .collect();
    format!(
        "impl ::core::fmt::Debug for {name} {{\n    \
         fn fmt(&self, f: &mut ::core::fmt::Formatter<'_>) -> ::core::fmt::Result {{\n        \
         f.debug_struct({name:?}){entries}.finish()\n    }}\n}}\n"
    )
}

fn string_enum(name: &str, values: &[String], other: &str) -> String {
    let variants: String = last(values.iter(), |value| value.as_str() == other)
        .map(|value| {
            let fallback = if value == other { ", other" } else { "" };
            let default = if value == other {
                "    #[default]\n"
            } else {
                ""
            };
            format!(
                "{default}    #[serde(rename = {value:?}{fallback})]\n    {},\n",
                pascal(value)
            )
        })
        .collect();
    format!(
        "#[derive(::core::fmt::Debug, ::core::clone::Clone, ::core::marker::Copy, \
         ::core::default::Default, ::core::cmp::PartialEq, ::core::cmp::Eq, ::core::hash::Hash, \
         {SERDE})]\n\
         #[serde(crate = \"::kroma::serde\")]\n\
         pub enum {name} {{\n{variants}}}\n"
    )
}

fn union(name: &str, variants: &[Variant], (tag, other): (Option<&str>, Option<&str>)) -> String {
    let unit_default = unit_default(variants, other);
    let body: String = last(variants.iter(), |v| Some(v.wire.as_str()) == other)
        .map(|v| variant(v, other, unit_default))
        .collect();
    let tag = tag
        .map(|tag| format!(", tag = {tag:?}"))
        .unwrap_or_default();
    let derive_default = if unit_default.is_some() {
        "::core::default::Default, "
    } else {
        ""
    };
    let mut out = format!(
        "#[derive(::core::fmt::Debug, ::core::clone::Clone, {derive_default}\
         ::core::cmp::PartialEq, {SERDE})]\n\
         #[serde(crate = \"::kroma::serde\"{tag})]\n\
         #[allow(clippy::large_enum_variant)]\n\
         pub enum {name} {{\n{body}}}\n"
    );
    if let (None, Some(first)) = (unit_default, variants.first()) {
        out += &manual_default(name, first);
    }
    out
}

fn unit_default<'a>(variants: &'a [Variant], other: Option<&'a str>) -> Option<&'a str> {
    let wire = other.or_else(|| variants.first().map(|v| v.wire.as_str()))?;
    let unit = |v: &Variant| v.wire == wire && matches!(v.body, VariantBody::Unit);
    variants.iter().any(unit).then_some(wire)
}

fn variant(variant: &Variant, other: Option<&str>, default: Option<&str>) -> String {
    let wire = variant.wire.as_str();
    let fallback = if Some(wire) == other { ", other" } else { "" };
    let marker = if Some(wire) == default {
        "    #[default]\n"
    } else {
        ""
    };
    let ident = pascal(wire);
    let head = format!("{marker}    #[serde(rename = {wire:?}{fallback})]\n    {ident}");
    match &variant.body {
        VariantBody::Unit => format!("{head},\n"),
        VariantBody::Newtype(expr) => format!("{head}({}),\n", expr.rust("")),
        VariantBody::Struct(fields) => {
            let body: String = fields.iter().map(|f| field(f, Holder::Variant)).collect();
            format!("{head} {{\n{}    }},\n", indent(&body))
        }
    }
}

fn manual_default(name: &str, first: &Variant) -> String {
    let ident = pascal(&first.wire);
    let value = match &first.body {
        VariantBody::Unit => format!("Self::{ident}"),
        VariantBody::Newtype(_) => format!("Self::{ident}(::core::default::Default::default())"),
        VariantBody::Struct(fields) => {
            let set: Vec<String> = fields
                .iter()
                .map(|f| format!("{}: ::core::default::Default::default()", snake(&f.wire)))
                .collect();
            format!("Self::{ident} {{ {} }}", set.join(", "))
        }
    };
    format!(
        "impl ::core::default::Default for {name} {{\n    \
         fn default() -> Self {{\n        {value}\n    }}\n}}\n"
    )
}

fn last<T>(
    items: impl Iterator<Item = T>,
    is_last: impl Fn(&T) -> bool,
) -> impl Iterator<Item = T> {
    let (rest, last): (Vec<T>, Vec<T>) = items.partition(|item| !is_last(item));
    rest.into_iter().chain(last)
}

fn indent(lines: &str) -> String {
    lines.lines().map(|line| format!("    {line}\n")).collect()
}

pub(super) fn doc_attr(doc: Option<&str>, indent: &str) -> String {
    match doc {
        Some(text) => format!("{indent}#[doc = {text:?}]\n"),
        None => String::new(),
    }
}
