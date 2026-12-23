//! Pull-parsing of Torznab XML with quick-xml: the RSS search results (items
//! with `<torznab:attr>` extensions, CDATA titles, escaped entities) and the
//! `t=caps` capability document. Torznab error documents surface as `Err`.

mod caps;
mod items;
mod release;

pub use self::caps::parse_caps;
pub use self::items::parse_items;

use anyhow::Result;
use quick_xml::events::BytesStart;
use quick_xml::XmlVersion;

fn attributes<'a>(e: &'a BytesStart) -> impl Iterator<Item = Result<(String, String)>> + 'a {
    e.attributes().flatten().map(|attr| {
        let value = attr.normalized_value(XmlVersion::Implicit1_0)?.into_owned();
        Ok((attr.key.local_name().as_ref().to_string(), value))
    })
}

#[cfg(test)]
mod tests;
