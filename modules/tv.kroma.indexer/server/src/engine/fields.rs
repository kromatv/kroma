use std::collections::HashMap;

use crate::context::Context;
use crate::definition::{Definition, Field};
use crate::{filters, template, IndexerConfig, Release};

use super::base_context;
use super::release::to_release;

/// A place in a tracker's answer that a definition's selectors start from, in
/// whatever format the answer came.
pub(crate) trait Node: Clone {
    /// This node when the selector names it, else the first one it names below.
    fn find(&self, selector: &str, ctx: &Context) -> Option<Self>;

    fn text(&self, field: &Field) -> String;

    /// Whether this node is the one a `case` key stands for.
    fn is_case(&self, key: &str, ctx: &Context) -> bool {
        self.find(key, ctx).is_some()
    }
}

// What a release is nothing without. A row that lacks any other field keeps
// those it has.
const NEEDED: [&str; 2] = ["title", "download"];

/// The release each row holds, `rows` being what the rendered rows selector
/// matches. A row with no title or no download is left out.
pub(crate) fn releases<N: Node>(
    def: &Definition,
    cfg: &IndexerConfig,
    rows: impl FnOnce(&str) -> Vec<N>,
) -> anyhow::Result<Vec<Release>> {
    let ctx = base_context(def, cfg);
    let selector = def
        .search
        .rows
        .selector
        .as_deref()
        .ok_or_else(|| anyhow::anyhow!("definition has no rows selector"))?;
    Ok(rows(&template::render(selector, &ctx))
        .iter()
        .filter_map(|row| field_values(def, &ctx, row))
        .map(|values| to_release(def, cfg, &values))
        .filter(|release| !release.title.is_empty())
        .collect())
}

fn field_values(
    def: &Definition,
    base: &Context,
    row: &impl Node,
) -> Option<HashMap<String, String>> {
    let mut ctx = base.clone();
    for (name, field) in &def.search.fields {
        let value = field_value(field, row, &ctx);
        if value.is_none() && NEEDED.contains(&name.as_str()) {
            return None;
        }
        ctx.result.insert(name.clone(), value.unwrap_or_default());
    }
    Some(ctx.result)
}

fn field_value(field: &Field, row: &impl Node, ctx: &Context) -> Option<String> {
    let found =
        found_value(field, row, ctx).map(|value| filters::apply(&value, &field.filters, ctx));
    match &field.default {
        Some(default) if found.as_deref().unwrap_or_default().trim().is_empty() => {
            Some(template::render(default, ctx))
        }
        _ => found.or_else(|| field.optional.then(String::new)),
    }
}

fn found_value(field: &Field, row: &impl Node, ctx: &Context) -> Option<String> {
    if let Some(text) = &field.text {
        return Some(template::render(text, ctx));
    }
    let node = match &field.selector {
        Some(selector) => row.find(selector, ctx)?,
        None => row.clone(),
    };
    if field.case.is_empty() {
        return Some(node.text(field));
    }
    case_value(field, &node, ctx)
}

fn case_value(field: &Field, node: &impl Node, ctx: &Context) -> Option<String> {
    field
        .case
        .iter()
        .find(|(key, _)| *key == "*" || node.is_case(key, ctx))
        .map(|(_, value)| template::render(value, ctx))
}
