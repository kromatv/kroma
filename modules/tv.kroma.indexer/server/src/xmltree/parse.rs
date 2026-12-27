use quick_xml::escape::unescape;
use quick_xml::events::{BytesStart, Event};
use quick_xml::{Reader, XmlVersion};

use super::{XmlEl, XmlNode};

/// Parses into a synthetic root element holding the top-level nodes as
/// children. A body that stops being well-formed keeps what came before.
pub fn parse(body: &str) -> XmlEl {
    let mut reader = Reader::from_str(body);
    reader.config_mut().trim_text(false);
    let mut tree = Tree::default();
    loop {
        match reader.read_event() {
            Ok(Event::Eof) | Err(_) => break,
            Ok(event) => tree.grow(event),
        }
    }
    while let Some(element) = tree.open.pop() {
        tree.add(XmlNode::Element(element));
    }
    tree.root
}

#[derive(Default)]
struct Tree {
    root: XmlEl,
    open: Vec<XmlEl>,
}

impl Tree {
    fn grow(&mut self, event: Event) {
        match event {
            Event::Start(tag) => self.open.push(element(&tag)),
            Event::Empty(tag) => self.add(XmlNode::Element(element(&tag))),
            Event::End(_) => {
                let element = self.open.pop().unwrap_or_default();
                self.add(XmlNode::Element(element));
            }
            // quick-xml emits entities as separate GeneralRef events, so Text
            // carries literal text only (nothing to unescape).
            Event::Text(text) if !text.trim().is_empty() => self.add_text(&text),
            Event::GeneralRef(entity) => {
                self.add_text(&unescape(&format!("&{};", &*entity)).unwrap_or_default())
            }
            Event::CData(text) => self.add_text(&text),
            _ => {}
        }
    }

    fn add_text(&mut self, text: &str) {
        self.add(XmlNode::Text(text.to_string()));
    }

    fn add(&mut self, node: XmlNode) {
        let parent = self.open.last_mut().unwrap_or(&mut self.root);
        parent.children.push(node);
    }
}

fn element(tag: &BytesStart) -> XmlEl {
    XmlEl {
        name: tag.name().as_ref().to_owned(),
        attrs: read_attrs(tag),
        children: Vec::new(),
    }
}

fn read_attrs(tag: &BytesStart) -> Vec<(String, String)> {
    tag.attributes()
        .flatten()
        .map(|attr| {
            let value = attr
                .normalized_value(XmlVersion::Implicit1_0)
                .map(|text| text.into_owned())
                .unwrap_or_default();
            (attr.key.as_ref().to_owned(), value)
        })
        .collect()
}
