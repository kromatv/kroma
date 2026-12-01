use std::collections::{BTreeMap, BTreeSet};

use super::expr::{Expr, Scalar, is_type_name};
use super::file::{Contract, Envelope, MethodDef, Point};
use super::names::{pascal, snake};
use super::shapes::{Field, Omit, Shape, TypeDef, Variant, VariantBody};

type Types<'a> = BTreeMap<&'a str, &'a TypeDef>;

const TAKEN_TYPE_NAMES: [&str; 3] = ["Point", "Peer", "Provider"];
const TAKEN_METHOD_NAMES: [&str; 4] = ["one", "named", "all", "module"];

pub(super) fn contract(file: &Contract, name: &str) -> Result<(), String> {
    if file.definer != name {
        return Err(format!("the file defines `{}`, not `{name}`", file.definer));
    }
    let types: BTreeMap<&str, &TypeDef> = file.types.iter().map(|t| (t.name.as_str(), t)).collect();
    file.types.iter().try_for_each(|t| type_def(t, &types))?;
    file.points.iter().try_for_each(|p| point(p, &types))?;
    file.types
        .iter()
        .try_for_each(|t| acyclic(t, &types, &mut Vec::new()))
}

fn point(point: &Point, types: &Types) -> Result<(), String> {
    let at = format!("point `{}`", point.name);
    if !is_lower_name(&point.name, '-') {
        return Err(format!(
            "{at}: a point name is lowercase letters, digits and `-`"
        ));
    }
    if point.version == 0 || point.revision == 0 {
        return Err(format!("{at}: `version` and `revision` start at 1"));
    }
    if point.methods.is_empty() {
        return Err(format!("{at} has no method"));
    }
    unique(point.methods.iter().map(|m| snake(&m.name)), &at)?;
    point
        .methods
        .iter()
        .try_for_each(|m| method(m, &format!("{at}, method `{}`", m.name), types))
}

fn method(method: &MethodDef, at: &str, types: &Types) -> Result<(), String> {
    if !is_lower_name(&method.name, '-') && !is_lower_name(&method.name, '_') {
        return Err(format!(
            "{at}: a method name is lowercase letters, digits, `-` or `_`"
        ));
    }
    if TAKEN_METHOD_NAMES.contains(&snake(&method.name).as_str()) {
        return Err(format!("{at}: the generated Peer already takes that name"));
    }
    if let Some(ask) = &method.ask {
        value(ask, at, types)?;
    }
    answer(method, at, types)
}

fn answer(method: &MethodDef, at: &str, types: &Types) -> Result<(), String> {
    let bytes = method.answer == Expr::Scalar(Scalar::Bytes);
    if bytes != (method.envelope == Envelope::Bytes) {
        return Err(format!(
            "{at}: a `bytes` answer goes with the `bytes` envelope, and only it"
        ));
    }
    if bytes || method.answer == Expr::Scalar(Scalar::Unit) {
        return Ok(());
    }
    value(&method.answer, at, types)
}

fn type_def(def: &TypeDef, types: &Types) -> Result<(), String> {
    let at = format!("type `{}`", def.name);
    type_name(&def.name, &at)?;
    match &def.shape {
        Shape::Struct(fields) => struct_fields(fields, &at, types),
        Shape::Enum { values, other } => string_enum(values, other, &at),
        Shape::Union { .. } => union(def, &at, types),
    }
}

fn type_name(name: &str, at: &str) -> Result<(), String> {
    let taken = TAKEN_TYPE_NAMES.contains(&name) || name == "POINT";
    match is_type_name(name) && !taken {
        true => Ok(()),
        false => Err(format!(
            "{at}: a type name is PascalCase and not Point, Peer or Provider"
        )),
    }
}

fn string_enum(values: &[String], other: &str, at: &str) -> Result<(), String> {
    unique(values.iter().map(|v| pascal(v)), at)?;
    match values.iter().any(|value| value == other) {
        true => Ok(()),
        false => Err(format!("{at}: `other` is not one of its values")),
    }
}

fn union(def: &TypeDef, at: &str, types: &Types) -> Result<(), String> {
    let Shape::Union {
        variants,
        tag,
        other,
    } = &def.shape
    else {
        return Ok(());
    };
    let (tag, other) = (tag.as_deref(), other.as_deref());
    unique(variants.iter().map(|v| pascal(&v.wire)), at)?;
    let other_is_unit = variants
        .iter()
        .any(|v| Some(v.wire.as_str()) == other && matches!(v.body, VariantBody::Unit));
    match (tag, other) {
        (Some(_), _) if !other_is_unit => {
            return Err(format!(
                "{at}: a tagged union names a unit variant as `other`"
            ));
        }
        (None, Some(_)) => return Err(format!("{at}: only a tagged union takes `other`")),
        _ => {}
    }
    variants
        .iter()
        .try_for_each(|v| variant((v, tag), &format!("{at}, variant `{}`", v.wire), types))
}

fn variant(
    (variant, tag): (&Variant, Option<&str>),
    at: &str,
    types: &Types,
) -> Result<(), String> {
    match &variant.body {
        VariantBody::Unit => Ok(()),
        VariantBody::Newtype(expr) => newtype((expr, tag), at, types),
        VariantBody::Struct(fields) => variant_fields((fields, tag), at, types),
    }
}

fn newtype((expr, tag): (&Expr, Option<&str>), at: &str, types: &Types) -> Result<(), String> {
    value(expr, at, types)?;
    match tag.is_none() || names_a_struct(expr, types) {
        true => Ok(()),
        false => Err(format!("{at}: a tagged union wraps only a struct type")),
    }
}

fn variant_fields(
    (fields, tag): (&[Field], Option<&str>),
    at: &str,
    types: &Types,
) -> Result<(), String> {
    let reserved = |field: &Field| field.secret || Some(field.wire.as_str()) == tag;
    if fields.iter().any(reserved) {
        return Err(format!(
            "{at}: a variant field is neither `secret` nor the tag"
        ));
    }
    struct_fields(fields, at, types)
}

fn names_a_struct(expr: &Expr, types: &Types) -> bool {
    let shape = |name: &String| types.get(name.as_str()).map(|def| &def.shape);
    matches!(expr, Expr::Named(name) if matches!(shape(name), Some(Shape::Struct(_))))
}

fn struct_fields(fields: &[Field], at: &str, types: &Types) -> Result<(), String> {
    unique(fields.iter().map(|f| snake(&f.wire)), at)?;
    fields.iter().try_for_each(|f| {
        let at = format!("{at}, field `{}`", f.wire);
        if f.omit == Some(Omit::None) && !f.ty.is_optional() {
            return Err(format!("{at}: `omit: none` is for a `T?` field"));
        }
        value(&f.ty, &at, types)
    })
}

fn value(expr: &Expr, at: &str, types: &Types) -> Result<(), String> {
    if expr.holds_unit_or_bytes() {
        return Err(format!("{at}: `unit` and `bytes` are only whole answers"));
    }
    match expr
        .names()
        .into_iter()
        .find(|name| !types.contains_key(name))
    {
        Some(name) => Err(format!("{at}: no type `{name}` in the file")),
        None => Ok(()),
    }
}

fn acyclic<'a>(
    def: &'a TypeDef,
    types: &BTreeMap<&str, &'a TypeDef>,
    path: &mut Vec<&'a str>,
) -> Result<(), String> {
    if path.contains(&def.name.as_str()) {
        return Err(format!("type `{}` is recursive", def.name));
    }
    path.push(&def.name);
    for name in references(def) {
        if let Some(next) = types.get(name) {
            acyclic(next, types, path)?;
        }
    }
    path.pop();
    Ok(())
}

fn of_fields(fields: &[Field]) -> Vec<&str> {
    fields.iter().flat_map(|f| f.ty.names()).collect()
}

fn references(def: &TypeDef) -> Vec<&str> {
    match &def.shape {
        Shape::Struct(fields) => of_fields(fields),
        Shape::Enum { .. } => Vec::new(),
        Shape::Union { variants, .. } => variants
            .iter()
            .flat_map(|v| match &v.body {
                VariantBody::Unit => Vec::new(),
                VariantBody::Newtype(expr) => expr.names(),
                VariantBody::Struct(fields) => of_fields(fields),
            })
            .collect(),
    }
}

fn unique(idents: impl Iterator<Item = String>, at: &str) -> Result<(), String> {
    let mut seen = BTreeSet::new();
    for ident in idents {
        if !seen.insert(ident.clone()) {
            return Err(format!("{at}: two names become `{ident}` in Rust"));
        }
    }
    Ok(())
}

fn is_lower_name(name: &str, separator: char) -> bool {
    name.starts_with(|c: char| c.is_ascii_lowercase())
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == separator)
}
