//! The rows a plan is told to the install dialog and to an operation's progress in.

use kroma_module_supervisor::Origin;
use serde_json::{json, Map, Value};

use super::Planned;
use crate::catalog::{self, CatalogModule};

pub(super) fn entry_size(entry: &CatalogModule) -> Option<u64> {
    catalog::pick_artifact(entry).and_then(|a| a.size)
}

// The `{id, name, version, size}` core every plan/brief/opt-in row shares.
fn row_base(entry: &CatalogModule) -> Map<String, Value> {
    let mut row = Map::new();
    row.insert("id".into(), json!(entry.id));
    row.insert("name".into(), json!(entry.name));
    row.insert("version".into(), json!(entry.version));
    row.insert("size".into(), json!(entry_size(entry)));
    row.extend(catalog::declared_fields(entry));
    row.extend(catalog::places_fields(entry));
    row.insert("official".into(), json!(entry.official));
    row
}

pub(crate) fn entry_brief(entry: &CatalogModule) -> Value {
    Value::Object(row_base(entry))
}

pub(crate) fn plan_brief(plan: &[Planned<'_>]) -> Value {
    Value::Array(plan.iter().map(|p| entry_brief(p.entry)).collect())
}

pub(super) fn plan_row(p: &Planned<'_>, origin: &Origin) -> Value {
    let mut row = row_base(p.entry);
    let elsewhere = p.installed.is_some() && !catalog::listed_where_installed(p.entry, origin);
    row.insert("installedVersion".into(), json!(p.installed));
    let goes_back = p
        .installed
        .as_deref()
        .is_some_and(|installed| kroma_module_manifest::is_newer(installed, &p.entry.version));
    row.insert("goesBack".into(), json!(goes_back));
    row.insert("requested".into(), json!(p.requested));
    row.insert("widensPermissions".into(), json!(p.widens));
    row.insert("installedElsewhere".into(), json!(elsewhere));
    Value::Object(row)
}

/// Why an extra is offered: the module it is for, and the point it would answer
/// for it. `suggested` checks its box.
#[derive(Clone, Copy)]
pub(super) struct Reason<'r> {
    pub point: Option<&'r str>,
    pub for_name: &'r str,
    pub suggested: bool,
}

pub(super) fn optional_row(entry: &CatalogModule, why: Reason<'_>) -> Value {
    let mut row = row_base(entry);
    row.insert("description".into(), json!(entry.description));
    row.insert("point".into(), json!(why.point));
    row.insert("for".into(), json!(why.for_name));
    row.insert("suggested".into(), json!(why.suggested));
    Value::Object(row)
}
