use crate::context::Context;
use crate::definition::{Definition, Field};
use crate::xmltree::{self, XmlEl};
use crate::{template, IndexerConfig, Release};

use super::fields::{releases, Node};

/// Parse an XML search response (Torznab/Newznab feeds) into releases. Uses the
/// crate's namespaced-XML DOM rather than the HTML engine.
pub fn parse_xml(
    def: &Definition,
    cfg: &IndexerConfig,
    body: &str,
) -> anyhow::Result<Vec<Release>> {
    let doc = xmltree::parse(body);
    releases(def, cfg, |rows| xmltree::select_all(&doc, rows))
}

impl Node for &XmlEl {
    fn find(&self, selector: &str, ctx: &Context) -> Option<Self> {
        xmltree::find(self, &template::render(selector, ctx))
    }

    fn text(&self, field: &Field) -> String {
        match &field.attribute {
            Some(attr) => self.attr(attr).unwrap_or_default().to_string(),
            None => XmlEl::text(self),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::test_support::{cfg, rows_def};
    use super::*;

    const XML_FEED: &str = r#"<?xml version="1.0"?>
      <rss xmlns:torznab="http://torznab.com/">
      <channel>
        <item>
          <title>Obsession 2026 1080p</title>
          <guid>abc123</guid>
          <category>2000</category>
          <torznab:attr name="seeders" value="305"/>
          <torznab:attr name="size" value="2314321864"/>
        </item>
        <item>
          <title>Other 720p</title>
          <guid>def456</guid>
          <category>2000</category>
          <torznab:attr name="seeders" value="7"/>
          <torznab:attr name="size" value="1000"/>
        </item>
      </channel>
      </rss>"#;

    fn read(rows: &str, fields: &str, feed: &str) -> Vec<Release> {
        parse_xml(&rows_def(rows, fields), &cfg("https://x/"), feed).unwrap()
    }

    fn seeders_by(case: &str) -> Vec<Option<u32>> {
        let fields = format!("    title: {{selector: title}}\n    seeders: {{case: {case}}}");
        let rels = read("{selector: item}", &fields, XML_FEED);
        rels.iter().map(|release| release.seeders).collect()
    }

    #[test]
    fn parse_xml_extracts_items_and_attrs() {
        let rels = read(
            "{selector: item}",
            r#"
    title: {selector: title}
    guid: {selector: guid}
    category: {selector: category}
    seeders: {selector: "[name=seeders]", attribute: value}
    size: {selector: "[name=size]", attribute: value}
"#,
            XML_FEED,
        );

        assert_eq!(rels.len(), 2);
        assert_eq!(rels[0].title, "Obsession 2026 1080p");
        assert_eq!(rels[0].guid, "abc123");
        assert_eq!(rels[0].seeders, Some(305));
        assert_eq!(rels[0].size_bytes, Some(2_314_321_864));
        assert_eq!(rels[0].categories, vec![2000]);
        assert_eq!(rels[1].seeders, Some(7));
    }

    #[test]
    fn an_xml_row_with_no_title_is_dropped_and_defaults_fill_the_rest() {
        let rels = read(
            "{selector: item}",
            r#"
    title: {selector: title}
    category: {text: 2000}
    size: {selector: "[name=size]", attribute: value, default: 3 GB}
    leechers: {selector: "[name=leechers]", attribute: value, optional: true}
    guid: {selector: guid}
"#,
            r#"<?xml version="1.0"?>
          <rss xmlns:torznab="http://torznab.com/"><channel>
            <item><title>Has A Guid</title><guid>g1</guid></item>
            <item><guid>g2</guid></item>
          </channel></rss>"#,
        );

        assert_eq!(rels.len(), 1);
        assert_eq!(rels[0].title, "Has A Guid");
        assert_eq!(rels[0].guid, "g1");
        assert_eq!(rels[0].categories, vec![2000]);
        assert_eq!(rels[0].size_bytes, Some(3 * 1024 * 1024 * 1024));
        assert_eq!(rels[0].leechers, None);
    }

    #[test]
    fn an_xml_field_with_no_selector_reads_the_row_and_a_missing_attribute_is_empty() {
        let rels = read(
            "{selector: guid}",
            "    title: {}\n    seeders: {attribute: nosuchattr, optional: true}",
            r#"<?xml version="1.0"?><rss><channel><item><guid>abc123</guid></item></channel></rss>"#,
        );

        assert_eq!(rels.len(), 1);
        assert_eq!(rels[0].title, "abc123");
        assert_eq!(rels[0].seeders, None);
    }

    #[test]
    fn an_xml_case_switch_takes_its_first_match_then_its_star_then_nothing() {
        let seeded = seeders_by(r#"{"[name=seeders]": 100, "*": 0}"#);
        let starred = seeders_by(r#"{"[name=freeleech]": 100, "*": 7}"#);
        let unmatched = seeders_by(r#"{"[name=freeleech]": 100}"#);

        assert_eq!(seeded, [Some(100), Some(100)]);
        assert_eq!(starred, [Some(7), Some(7)]);
        assert_eq!(unmatched, [None, None]);
    }
}
