use anyhow::{bail, Result};
use quick_xml::events::{BytesRef, BytesStart, Event};
use quick_xml::Reader;

use super::attributes;
use super::release::{apply_attr, apply_enclosure, field_named, settle, Apply};
use crate::Release;

/// Parse a Torznab RSS search response into releases.
pub fn parse_items(xml: &[u8]) -> Result<Vec<Release>> {
    let mut reader = Reader::from_reader(xml);
    // A field split across text, entity and CDATA events keeps its inner
    // spacing; its ends are trimmed when its element closes.
    reader.config_mut().trim_text(false);
    let mut items = Items::default();
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf)? {
            Event::Eof => return Ok(items.done),
            event => items.read(event)?,
        }
        buf.clear();
    }
}

#[derive(Default)]
struct Items {
    current: Option<Release>,
    field: Option<Apply>,
    text: String,
    done: Vec<Release>,
}

impl Items {
    fn read(&mut self, event: Event) -> Result<()> {
        match event {
            Event::Start(e) => self.open(e.local_name().as_ref()),
            Event::Empty(e) => return self.read_empty(&e),
            Event::Text(text) => self.push_text(&text),
            Event::GeneralRef(entity) => self.push_text(&resolve_entity(&entity)),
            Event::CData(text) => self.push_text(&text),
            Event::End(e) => self.close(e.local_name().as_ref()),
            _ => {}
        }
        Ok(())
    }

    fn open(&mut self, element: &str) {
        self.text.clear();
        if element == "item" {
            self.current = Some(Release::default());
        }
        self.field = self.current.as_ref().and_then(|_| field_named(element));
    }

    fn read_empty(&mut self, e: &BytesStart) -> Result<()> {
        match (e.local_name().as_ref(), self.current.as_mut()) {
            ("error", _) => read_error(e),
            ("enclosure", Some(release)) => read_enclosure(e, release),
            ("attr", Some(release)) => read_attr(e, release),
            _ => Ok(()),
        }
    }

    fn push_text(&mut self, text: &str) {
        if self.field.is_some() {
            self.text.push_str(text);
        }
    }

    fn close(&mut self, element: &str) {
        self.flush_field();
        if element == "item" {
            self.done.extend(
                self.current
                    .take()
                    .filter(|release| !release.title.is_empty())
                    .map(settle),
            );
        }
    }

    fn flush_field(&mut self) {
        let text = std::mem::take(&mut self.text);
        let text = text.trim();
        if let (Some(release), Some(apply)) = (self.current.as_mut(), self.field.take()) {
            if !text.is_empty() {
                apply(release, text);
            }
        }
    }
}

fn read_error(e: &BytesStart) -> Result<()> {
    let mut code = String::new();
    let mut description = String::new();
    for attribute in attributes(e) {
        let (name, value) = attribute?;
        match name.as_str() {
            "code" => code = value,
            "description" => description = value,
            _ => {}
        }
    }
    bail!("torznab error {code}: {description}");
}

fn read_enclosure(e: &BytesStart, release: &mut Release) -> Result<()> {
    for attribute in attributes(e) {
        let (name, value) = attribute?;
        apply_enclosure(release, &name, value);
    }
    Ok(())
}

fn read_attr(e: &BytesStart, release: &mut Release) -> Result<()> {
    let (mut name, mut value) = (String::new(), String::new());
    for attribute in attributes(e) {
        let (key, text) = attribute?;
        match key.as_str() {
            "name" => name = text,
            "value" => value = text,
            _ => {}
        }
    }
    apply_attr(release, &name, &value);
    Ok(())
}

// quick-xml hands over the `amp` of `&amp;` or the `#38` of `&#38;`. An entity
// XML does not define reads as nothing.
fn resolve_entity(entity: &BytesRef) -> String {
    quick_xml::escape::unescape(&format!("&{};", &**entity))
        .map(std::borrow::Cow::into_owned)
        .unwrap_or_default()
}
