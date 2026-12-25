//! A tiny XML DOM + CSS-subset selector for `type: xml` definitions (Torznab /
//! Newznab feeds). `scraper` is HTML-only and mangles namespaced XML, so those
//! responses are parsed here instead. Namespaced tags keep their prefix verbatim.

mod parse;
mod select;

pub use parse::parse;
pub use select::{find, select_all, select_first};

/// One XML element (text is flattened into child text nodes).
#[derive(Debug, Default)]
pub struct XmlEl {
    pub name: String,
    pub attrs: Vec<(String, String)>,
    pub children: Vec<XmlNode>,
}

#[derive(Debug)]
pub enum XmlNode {
    Element(XmlEl),
    Text(String),
}

impl XmlEl {
    /// All descendant text, concatenated + whitespace-normalized.
    pub fn text(&self) -> String {
        let mut out = String::new();
        self.collect_text(&mut out);
        out.split_whitespace().collect::<Vec<_>>().join(" ")
    }

    fn collect_text(&self, out: &mut String) {
        for c in &self.children {
            match c {
                XmlNode::Text(t) => out.push_str(t),
                XmlNode::Element(e) => e.collect_text(out),
            }
        }
    }

    pub fn attr(&self, name: &str) -> Option<&str> {
        self.attrs
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    }

    fn child_elements(&self) -> impl Iterator<Item = &XmlEl> {
        self.children.iter().filter_map(|n| match n {
            XmlNode::Element(e) => Some(e),
            XmlNode::Text(_) => None,
        })
    }

    fn descendant_elements<'a>(&'a self, out: &mut Vec<&'a XmlEl>) {
        for e in self.child_elements() {
            out.push(e);
            e.descendant_elements(out);
        }
    }
}

#[cfg(test)]
mod tests;
