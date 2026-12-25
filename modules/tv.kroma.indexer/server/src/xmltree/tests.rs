use super::*;

const RSS: &str = r#"<?xml version="1.0"?>
      <rss version="2.0" xmlns:torznab="http://torznab.com/">
      <channel>
        <title>Feed</title>
        <item>
          <title>Obsession 2026 1080p</title>
          <guid>abc123</guid>
          <link>https://x/dl?a=1&amp;b=2</link>
          <category>2000</category>
          <torznab:attr name="seeders" value="305"/>
          <torznab:attr name="size" value="2314321864"/>
        </item>
        <item>
          <title>Other</title>
          <guid>def456</guid>
        </item>
      </channel>
      </rss>"#;

#[test]
fn parses_and_selects_rows() {
    let doc = parse(RSS);
    let rows = select_all(&doc, "rss > channel > item");
    assert_eq!(rows.len(), 2);
    assert_eq!(
        select_first(rows[0], "title").unwrap().text(),
        "Obsession 2026 1080p"
    );
    assert_eq!(select_first(rows[0], "guid").unwrap().text(), "abc123");
    assert_eq!(
        select_first(rows[0], "link").unwrap().text(),
        "https://x/dl?a=1&b=2"
    );
}

#[test]
fn attribute_selectors_on_torznab_attr() {
    let doc = parse(RSS);
    let row = select_all(&doc, "item")[0];
    let seeders = select_first(row, "[name=seeders]").unwrap();
    assert_eq!(seeders.attr("value"), Some("305"));
    assert_eq!(
        select_first(row, "torznab\\:attr[name=size]").map(|e| e.attr("value").unwrap()),
        None
    );
    assert_eq!(
        select_first(row, "[name=size]").unwrap().attr("value"),
        Some("2314321864")
    );
}

#[test]
fn descendant_vs_child_combinator() {
    let doc = parse(RSS);
    assert_eq!(select_all(&doc, "channel item").len(), 2);
    assert!(select_all(&doc, "rss > item").is_empty());
    assert_eq!(select_all(&doc, "channel > item").len(), 2);
}

#[test]
fn contains_selector_filters_by_text() {
    let doc = parse(RSS);
    let hit = select_all(&doc, "item:contains(Obsession)");
    assert_eq!(hit.len(), 1);
    assert_eq!(select_first(hit[0], "guid").unwrap().text(), "abc123");
    assert!(select_all(&doc, "item:contains(Nope)").is_empty());
}

#[test]
fn attribute_presence_and_empty_selector() {
    let doc = parse(RSS);
    assert_eq!(select_all(&doc, "[value]").len(), 2);
    assert!(select_all(&doc, "").is_empty());
    assert!(select_first(&doc, "nonexistent").is_none());
}

#[test]
fn text_flattening_and_cdata() {
    let xml = r#"<root><a>  hello   world  </a><b><![CDATA[raw & data]]></b></root>"#;
    let doc = parse(xml);
    assert_eq!(select_first(&doc, "a").unwrap().text(), "hello world");
    assert_eq!(select_first(&doc, "b").unwrap().text(), "raw & data");
}

#[test]
fn unclosed_elements_collapse_into_tree() {
    let xml = r#"<rss><channel><item><title>X 1080p</title>"#;
    let doc = parse(xml);
    let item = select_first(&doc, "item").unwrap();
    assert_eq!(select_first(item, "title").unwrap().text(), "X 1080p");
}

#[test]
fn a_feed_that_stops_being_well_formed_keeps_what_was_read_before_the_break() {
    let xml = r#"<rss><channel><item><title>Good 1080p</title></item></wrong>
          <item><title>Never Read</title></item></channel></rss>"#;
    let doc = parse(xml);
    let items = select_all(&doc, "item");
    assert_eq!(
        items.len(),
        1,
        "the parser must stop at the fault, not restart after it"
    );
    assert_eq!(
        select_first(items[0], "title").unwrap().text(),
        "Good 1080p"
    );
}

#[test]
fn a_contains_with_an_empty_argument_filters_nothing() {
    let doc = parse(RSS);
    assert_eq!(select_all(&doc, "item:contains()").len(), 2);
    assert_eq!(select_all(&doc, r#"item:contains("")"#).len(), 2);
}

#[test]
fn a_contains_the_definition_never_closed_filters_nothing_rather_than_everything() {
    let doc = parse(RSS);
    assert_eq!(select_all(&doc, "item:contains(Alpha").len(), 2);
}

#[test]
fn a_comment_and_an_instruction_leave_no_text() {
    let doc = parse("<a>one<!-- hidden --><?php echo ?> two</a>");

    assert_eq!(select_first(&doc, "a").unwrap().text(), "one two");
}

#[test]
fn an_entity_no_xml_defines_is_dropped() {
    let doc = parse("<a>one&bogus;two</a>");

    assert_eq!(select_first(&doc, "a").unwrap().text(), "onetwo");
}

#[test]
fn an_attribute_selector_needs_every_attribute_and_reads_past_quotes_and_spaces() {
    let doc = parse(r#"<r><a k="1" j="2">both</a><a k="1">one</a></r>"#);

    let both = select_all(&doc, r#"a[k="1"][j=2]"#);
    let quoted = select_all(&doc, "a[k='1']");
    let wrong = select_all(&doc, "a[k=2]");

    assert_eq!(both.len(), 1);
    assert_eq!(quoted.len(), 2);
    assert!(wrong.is_empty());
}

#[test]
fn an_element_is_found_before_what_it_holds_when_the_selector_names_it() {
    let doc = parse("<r><a>one<b><a>two</a></b></a></r>");
    let outer = select_first(&doc, "a").unwrap();

    let named = find(outer, "a:contains(one)").unwrap();
    let below = find(outer, "b > a").unwrap();

    assert_eq!(named.text(), "onetwo");
    assert_eq!(below.text(), "two");
    assert!(find(outer, "i").is_none());
}

#[test]
fn a_star_matches_any_tag_and_a_tag_matches_in_any_case() {
    let doc = parse("<r><Item>a</Item><other>b</other></r>");

    assert_eq!(select_all(&doc, "r > *").len(), 2);
    assert_eq!(select_all(&doc, "ITEM").len(), 1);
}
