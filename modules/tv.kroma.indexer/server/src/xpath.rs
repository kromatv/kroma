//! XPath selector support (a minority of definitions use it instead of CSS).
//!
//! `scraper` is CSS-only, so an XPath definition is parsed on a separate
//! `libxml2` path here rather than shoehorned into the CSS DOM. Definitions are
//! consistent within themselves (all-CSS or all-XPath), so the engine routes a
//! whole definition to one path (see [`crate::engine::uses_xpath`]).
//!
//! Gated behind the `xpath` cargo feature so the default (musl) build stays
//! pure-Rust; without it, an XPath definition surfaces a clear "rebuild with
//! the xpath feature" error instead of silently finding nothing.

#![cfg(feature = "xpath")]

use std::cell::RefCell;

use anyhow::{anyhow, Result};
use libxml::parser::Parser;
use libxml::tree;
use libxml::xpath::Context as XpathCtx;

use crate::context::Context;
use crate::definition::{Definition, Field};
use crate::engine::fields::{releases, Node};
use crate::selector::normalize_ws;
use crate::{template, IndexerConfig, Release};

/// Parse an HTML body whose selectors are XPath into releases.
pub fn parse_html(def: &Definition, cfg: &IndexerConfig, body: &str) -> Result<Vec<Release>> {
    let doc = Parser::default_html()
        .parse_string(body)
        .map_err(|e| anyhow!("libxml parse: {e:?}"))?;
    let document = Document(RefCell::new(
        XpathCtx::new(&doc).map_err(|_| anyhow!("libxml xpath context"))?,
    ));
    releases(def, cfg, |rows| document.select(rows, None))
}

struct Document(RefCell<XpathCtx>);

impl Document {
    fn select(&self, xpath: &str, from: Option<&tree::Node>) -> Vec<XpathNode<'_>> {
        let mut context = self.0.borrow_mut();
        if from.is_some_and(|node| context.set_context_node(node).is_err()) {
            return Vec::new();
        }
        let Ok(found) = context.evaluate(xpath) else {
            return Vec::new();
        };
        found
            .get_nodes_as_vec()
            .into_iter()
            .map(|node| XpathNode {
                document: self,
                node,
            })
            .collect()
    }
}

#[derive(Clone)]
struct XpathNode<'a> {
    document: &'a Document,
    node: tree::Node,
}

impl Node for XpathNode<'_> {
    fn find(&self, selector: &str, ctx: &Context) -> Option<Self> {
        let xpath = template::render(selector, ctx);
        self.document
            .select(&xpath, Some(&self.node))
            .into_iter()
            .next()
    }

    fn text(&self, field: &Field) -> String {
        if let Some(attr) = &field.attribute {
            return attribute_text(&self.node, attr);
        }
        normalize_ws(&self.node.get_content())
    }
}

fn attribute_text(node: &tree::Node, attr: &str) -> String {
    let value = node.get_attribute(attr).unwrap_or_default();
    value.trim().to_string()
}
