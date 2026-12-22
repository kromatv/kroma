use std::collections::HashMap;

use crate::context::Context;
use crate::definition::{Definition, Field};
use crate::{filters, template, IndexerConfig, Release};

use super::base_context;
use super::release::to_release;

/// A place in a tracker's answer that a definition's selectors start from, in
/// whatever format the answer came.
pub(crate) trait Node: Clone {
    fn find(&self, selector: &str, ctx: &Context) -> Option<Self>;

    fn text(&self, field: &Field) -> String;

    /// Whether finding this node picks the `case` value its selector stands for.
    fn picks_case(&self) -> bool {
        true
    }
}

/// The release each row holds, `rows` being what the rendered rows selector
/// matches. A row that lacks a required field is left out.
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
        .collect())
}

fn field_values(
    def: &Definition,
    base: &Context,
    row: &impl Node,
) -> Option<HashMap<String, String>> {
    let mut ctx = base.clone();
    for (name, field) in &def.search.fields {
        let value = field_value(field, row, &ctx)?;
        ctx.result.insert(name.clone(), value);
    }
    Some(ctx.result)
}

fn field_value(field: &Field, row: &impl Node, ctx: &Context) -> Option<String> {
    let value = found_value(field, row, ctx).or_else(|| missing_value(field, ctx))?;
    Some(filters::apply(&value, &field.filters, ctx))
}

fn found_value(field: &Field, row: &impl Node, ctx: &Context) -> Option<String> {
    if let Some(text) = &field.text {
        return Some(template::render(text, ctx));
    }
    if !field.case.is_empty() {
        return case_value(field, row, ctx);
    }
    match &field.selector {
        Some(selector) => row.find(selector, ctx).map(|node| node.text(field)),
        None => Some(row.text(field)),
    }
}

fn case_value(field: &Field, row: &impl Node, ctx: &Context) -> Option<String> {
    let picked = |selector: &str| {
        selector != "*"
            && row
                .find(selector, ctx)
                .is_some_and(|node| node.picks_case())
    };
    field
        .case
        .iter()
        .find(|(selector, _)| picked(selector))
        .map(|(_, value)| value)
        .or_else(|| field.case.get("*"))
        .map(|value| template::render(value, ctx))
}

fn missing_value(field: &Field, ctx: &Context) -> Option<String> {
    match &field.default {
        Some(default) => Some(template::render(default, ctx)),
        None => field.optional.then(String::new),
    }
}
