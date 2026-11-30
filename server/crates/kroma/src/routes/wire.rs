use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet, VecDeque};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::sync::Arc;

use serde_json::{Map, Value, json};

/// A type a route takes or answers, described as a JSON Schema for the
/// module's generated client. `#[kroma::dto]` implements it, and so does
/// `#[derive(kroma::Wire)]` beside a type's own serde derives.
#[diagnostic::on_unimplemented(
    message = "`{Self}` is not a type a route can take or answer",
    note = "mark it `#[kroma::dto]`, or derive `kroma::Wire` beside its own serde derives"
)]
pub trait Wire {
    /// Whether a field of this type may be left out: `true` for an `Option`.
    const OPTIONAL: bool = false;

    fn schema(types: &mut Types) -> Value;
}

/// The named types a set of routes reaches, each described once. A schema
/// refers to one as `{ "$ref": "#/types/<name>" }`.
#[derive(Default)]
pub struct Types {
    schemas: BTreeMap<String, Value>,
    owners: BTreeMap<String, &'static str>,
}

impl Types {
    /// A reference to the type `name`, which `owner` (its full Rust path) is,
    /// described by `describe` the first time it is met. A second type with
    /// the same name is kept under its full path instead.
    pub fn named(
        &mut self,
        name: &'static str,
        owner: &'static str,
        describe: impl FnOnce(&mut Types) -> Value,
    ) -> Value {
        let key = self.key_for(name, owner);
        if !self.schemas.contains_key(&key) {
            self.schemas.insert(key.clone(), Value::Null);
            let schema = describe(self);
            self.schemas.insert(key.clone(), schema);
        }
        json!({ "$ref": format!("#/types/{key}") })
    }

    pub fn into_map(self) -> BTreeMap<String, Value> {
        self.schemas
    }

    fn key_for(&mut self, name: &'static str, owner: &'static str) -> String {
        match self.owners.get(name) {
            Some(known) if *known != owner => {
                owner.replace(|c: char| !c.is_ascii_alphanumeric(), "_")
            }
            Some(_) => name.to_string(),
            None => {
                self.owners.insert(name.to_string(), owner);
                name.to_string()
            }
        }
    }
}

/// The schema of a struct whose fields are `(name, schema, required)`.
pub fn object(fields: Vec<(&'static str, Value, bool)>) -> Value {
    let required: Vec<&str> = fields.iter().filter(|f| f.2).map(|f| f.0).collect();
    let properties: Map<String, Value> = fields
        .into_iter()
        .map(|(name, schema, _)| (name.to_string(), schema))
        .collect();
    json!({ "type": "object", "properties": properties, "required": required })
}

/// One field of a struct, required unless its type is optional.
pub fn field<T: Wire + ?Sized>(
    types: &mut Types,
    name: &'static str,
) -> (&'static str, Value, bool) {
    (name, T::schema(types), !T::OPTIONAL)
}

/// One field of a struct that serde may leave out.
pub fn skippable<T: Wire + ?Sized>(
    types: &mut Types,
    name: &'static str,
) -> (&'static str, Value, bool) {
    (name, T::schema(types), false)
}

/// The schema of an enum whose variants are all units, by their wire names.
pub fn one_of(names: &[&str]) -> Value {
    json!({ "enum": names })
}

macro_rules! scalar {
    ($kind:literal: $($ty:ty),+) => {
        $(impl Wire for $ty {
            fn schema(_: &mut Types) -> Value {
                json!({ "type": $kind })
            }
        })+
    };
}

scalar!("string": String, str, char, IpAddr, Ipv4Addr, Ipv6Addr);
scalar!("boolean": bool);
scalar!("integer": i8, i16, i32, i64, isize, u8, u16, u32, u64, usize);
scalar!("number": f32, f64);

macro_rules! sequence {
    ($($ty:ident),+) => {
        $(impl<T: Wire> Wire for $ty<T> {
            fn schema(types: &mut Types) -> Value {
                json!({ "type": "array", "items": T::schema(types) })
            }
        })+
    };
}

sequence!(Vec, VecDeque, BTreeSet, HashSet);

impl<T: Wire> Wire for [T] {
    fn schema(types: &mut Types) -> Value {
        Vec::<T>::schema(types)
    }
}

impl<T: Wire> Wire for Option<T> {
    const OPTIONAL: bool = true;

    fn schema(types: &mut Types) -> Value {
        json!({ "anyOf": [T::schema(types), { "type": "null" }] })
    }
}

impl<K, V: Wire, S> Wire for HashMap<K, V, S> {
    fn schema(types: &mut Types) -> Value {
        json!({ "type": "object", "additionalProperties": V::schema(types) })
    }
}

impl<K, V: Wire> Wire for BTreeMap<K, V> {
    fn schema(types: &mut Types) -> Value {
        HashMap::<K, V>::schema(types)
    }
}

impl Wire for Value {
    fn schema(_: &mut Types) -> Value {
        json!({})
    }
}

macro_rules! pointer {
    ($($ty:ident),+) => {
        $(impl<T: Wire + ?Sized> Wire for $ty<T> {
            const OPTIONAL: bool = T::OPTIONAL;

            fn schema(types: &mut Types) -> Value {
                T::schema(types)
            }
        })+
    };
}

pointer!(Box, Arc);

impl<T: Wire + ?Sized> Wire for &T {
    const OPTIONAL: bool = T::OPTIONAL;

    fn schema(types: &mut Types) -> Value {
        T::schema(types)
    }
}

impl Wire for Cow<'_, str> {
    fn schema(types: &mut Types) -> Value {
        String::schema(types)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_named_type_is_described_once_and_referred_to() {
        let mut types = Types::default();

        let first = types.named("Note", "a::Note", |_| json!({ "type": "object" }));
        let second = types.named("Note", "a::Note", |_| json!({ "type": "never" }));

        assert_eq!(first, json!({ "$ref": "#/types/Note" }));
        assert_eq!(second, first);
        assert_eq!(types.into_map()["Note"], json!({ "type": "object" }));
    }

    #[test]
    fn a_second_type_with_the_same_name_is_kept_under_its_full_path() {
        let mut types = Types::default();
        types.named("Status", "a::Status", |_| json!({ "enum": ["on"] }));

        let other = types.named("Status", "b::Status", |_| json!({ "enum": ["off"] }));

        assert_eq!(other, json!({ "$ref": "#/types/b__Status" }));
        assert_eq!(types.into_map().len(), 2);
    }

    #[test]
    fn an_optional_field_is_not_required() {
        let mut types = Types::default();

        let described = object(vec![
            field::<String>(&mut types, "body"),
            field::<Option<String>>(&mut types, "note"),
        ]);

        assert_eq!(described["required"], json!(["body"]));
    }
}
