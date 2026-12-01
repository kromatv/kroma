use super::json::Value;

use super::expr::Expr;
use super::file::{self, Object, entries, flag, keyed, known, object, optional_string};

pub(super) struct TypeDef {
    pub(super) name: String,
    pub(super) doc: Option<String>,
    pub(super) shape: Shape,
}

pub(super) enum Shape {
    Struct(Vec<Field>),
    Enum {
        values: Vec<String>,
        other: String,
    },
    Union {
        variants: Vec<Variant>,
        tag: Option<String>,
        other: Option<String>,
    },
}

pub(super) struct Field {
    pub(super) wire: String,
    pub(super) ty: Expr,
    pub(super) doc: Option<String>,
    pub(super) aliases: Vec<String>,
    pub(super) omit: Option<Omit>,
    pub(super) deprecated: Option<String>,
    pub(super) secret: bool,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Omit {
    None,
    Empty,
}

pub(super) struct Variant {
    pub(super) wire: String,
    pub(super) body: VariantBody,
}

pub(super) enum VariantBody {
    Unit,
    Newtype(Expr),
    Struct(Vec<Field>),
}

const FIELD_KEYS: [&str; 6] = ["type", "doc", "aliases", "omit", "deprecated", "secret"];

type ShapeOf = fn(Object, &str) -> Result<Shape, String>;

const SHAPES: [(&str, &[&str], ShapeOf); 3] = [
    ("fields", &["fields", "doc"], struct_shape),
    ("enum", &["enum", "other", "doc"], string_enum),
    ("union", &["union", "tag", "other", "doc"], union),
];

pub(super) fn type_def(name: &str, body: &Value) -> Result<TypeDef, String> {
    let at = format!("type `{name}`");
    let body = object(body, &at)?;
    let shape = shape(body, &at)?;
    Ok(TypeDef {
        name: name.to_owned(),
        doc: optional_string(body, "doc", &at)?,
        shape,
    })
}

fn shape(body: Object, at: &str) -> Result<Shape, String> {
    let Some((_, keys, shape_of)) = SHAPES.iter().find(|(key, ..)| body.contains_key(key)) else {
        return Err(format!("{at} has none of `fields`, `enum` or `union`"));
    };
    known(body, at, keys)?;
    shape_of(body, at)
}

fn struct_shape(body: Object, at: &str) -> Result<Shape, String> {
    fields(body, at).map(Shape::Struct)
}

fn fields(body: Object, at: &str) -> Result<Vec<Field>, String> {
    entries(body, "fields")
        .map_err(|e| format!("{at}: {e}"))?
        .into_iter()
        .map(|(wire, spec)| field(wire, spec, &format!("{at}, field `{wire}`")))
        .collect()
}

fn field(wire: &str, spec: &Value, at: &str) -> Result<Field, String> {
    match spec.as_str() {
        Some(text) => file::expr(text, at).map(|ty| Field::plain(wire, ty)),
        None => spelled_out(wire, keyed(spec, at, &FIELD_KEYS)?, at),
    }
}

fn spelled_out(wire: &str, spec: Object, at: &str) -> Result<Field, String> {
    Ok(Field {
        wire: wire.to_owned(),
        ty: file::typed(spec, "type", at)?,
        doc: optional_string(spec, "doc", at)?,
        aliases: aliases(spec, at)?,
        omit: omit(spec, at)?,
        deprecated: deprecated(spec, at)?,
        secret: flag(spec, "secret", at)?,
    })
}

impl Field {
    fn plain(wire: &str, ty: Expr) -> Self {
        Self {
            wire: wire.to_owned(),
            ty,
            doc: None,
            aliases: Vec::new(),
            omit: None,
            deprecated: None,
            secret: false,
        }
    }
}

fn aliases(spec: Object, at: &str) -> Result<Vec<String>, String> {
    let Some(list) = spec.get("aliases") else {
        return Ok(Vec::new());
    };
    strings(list).ok_or_else(|| format!("{at}: `aliases` is a list of strings"))
}

fn strings(list: &Value) -> Option<Vec<String>> {
    list.as_array()?
        .iter()
        .map(|item| item.as_str().map(str::to_owned))
        .collect()
}

fn omit(spec: Object, at: &str) -> Result<Option<Omit>, String> {
    match optional_string(spec, "omit", at)?.as_deref() {
        None => Ok(None),
        Some("none") => Ok(Some(Omit::None)),
        Some("empty") => Ok(Some(Omit::Empty)),
        Some(other) => Err(format!("{at}: `omit` is none or empty, not `{other}`")),
    }
}

fn deprecated(spec: Object, at: &str) -> Result<Option<String>, String> {
    match spec.get("deprecated") {
        None | Some(Value::Bool(false)) => Ok(None),
        Some(Value::Bool(true)) => Ok(Some(String::new())),
        Some(Value::String(why)) => Ok(Some(why.clone())),
        Some(_) => Err(format!("{at}: `deprecated` is true or a string")),
    }
}

fn string_enum(body: Object, at: &str) -> Result<Shape, String> {
    let values = body
        .get("enum")
        .and_then(strings)
        .ok_or_else(|| format!("{at}: `enum` is a list of strings"))?;
    let other = optional_string(body, "other", at)?
        .ok_or_else(|| format!("{at}: an enum declares `other`, what an unknown value reads as"))?;
    Ok(Shape::Enum { values, other })
}

fn union(body: Object, at: &str) -> Result<Shape, String> {
    let variants = entries(body, "union")
        .map_err(|e| format!("{at}: {e}"))?
        .into_iter()
        .map(|(wire, spec)| variant(wire, spec, &format!("{at}, variant `{wire}`")))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Shape::Union {
        variants,
        tag: optional_string(body, "tag", at)?,
        other: optional_string(body, "other", at)?,
    })
}

fn variant(wire: &str, spec: &Value, at: &str) -> Result<Variant, String> {
    let body = match spec {
        Value::String(text) if text == "unit" => VariantBody::Unit,
        Value::String(text) => VariantBody::Newtype(file::expr(text, at)?),
        Value::Object(spec) => {
            known(spec, at, &["fields"])?;
            VariantBody::Struct(fields(spec, at)?)
        }
        _ => return Err(format!("{at} is \"unit\", a type, or {{\"fields\": ...}}")),
    };
    Ok(Variant {
        wire: wire.to_owned(),
        body,
    })
}
