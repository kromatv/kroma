use scraper::ElementRef;

use crate::context::Context;
use crate::definition::{Definition, Field};
use crate::{selector, template, IndexerConfig, Release};

use super::fields::{releases, Node};

/// Parse an HTML search response into releases (CSS path).
pub fn parse_html(
    def: &Definition,
    cfg: &IndexerConfig,
    body: &str,
) -> anyhow::Result<Vec<Release>> {
    let doc = selector::parse_document(body);
    releases(def, cfg, |rows| {
        selector::select_all(doc.root_element(), rows)
    })
}

impl Node for ElementRef<'_> {
    fn find(&self, selector: &str, ctx: &Context) -> Option<Self> {
        selector::select_first(*self, &template::render(selector, ctx))
    }

    fn text(&self, field: &Field) -> String {
        match (&field.attribute, &field.remove) {
            (None, Some(remove)) => selector::element_text_removing(*self, remove),
            (attr, _) => selector::element_value(*self, attr.as_deref()),
        }
    }
}

#[cfg(test)]
mod tests;
