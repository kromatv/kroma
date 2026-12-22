use super::super::test_support::{build_def, cfg};
use super::*;

#[test]
fn parse_html_extracts_rows() {
    let def = build_def(
        r#"
id: t
name: T
caps:
  categorymappings:
    - {id: "1", cat: "Movies/HD"}
search:
  rows:
    selector: "table.results tr.torrent"
  fields:
    title:
      selector: "td.name a"
    details:
      selector: "td.name a"
      attribute: href
    download:
      selector: "td.name a"
      attribute: href
    size:
      selector: "td.size"
    seeders:
      selector: "td.seeders"
    category:
      text: "1"
"#,
    );
    let cfg = cfg("https://site.to/");
    let body = r#"
          <table class="results">
            <tr class="torrent">
              <td class="name"><a href="/t/1">Cool Movie 2020</a></td>
              <td class="size">1.5 GB</td>
              <td class="seeders">10</td>
            </tr>
            <tr class="torrent">
              <td class="name"><a href="/t/2">Other Show</a></td>
              <td class="size">700 MB</td>
              <td class="seeders">3</td>
            </tr>
          </table>
        "#;
    let rels = parse_html(&def, &cfg, body).unwrap();
    assert_eq!(rels.len(), 2);
    assert_eq!(rels[0].title, "Cool Movie 2020");
    assert_eq!(rels[0].details_url.as_deref(), Some("https://site.to/t/1"));
    assert_eq!(rels[0].link.as_deref(), Some("https://site.to/t/1"));
    assert_eq!(rels[0].size_bytes, Some(1_610_612_736));
    assert_eq!(rels[0].seeders, Some(10));
    assert_eq!(rels[0].categories, vec![2040]);
    assert_eq!(rels[1].seeders, Some(3));
}

#[test]
fn parse_html_skips_required_miss_and_honors_optional_default() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  rows:
    selector: "tr.r"
  fields:
    title:
      selector: "td.title"
    size:
      selector: "td.size"
      default: "2 GB"
    seeders:
      selector: "td.seeders"
      optional: true
    grabs:
      selector: "td.grabs"
"#,
    );
    let cfg = cfg("https://x/");
    let body = r#"
          <table>
            <tr class="r"><td class="title">Good</td><td class="grabs">7</td></tr>
            <tr class="r"><td class="title">NoGrabs</td></tr>
          </table>
        "#;
    let rels = parse_html(&def, &cfg, body).unwrap();
    // Second row misses the required (non-optional, no-default) `grabs`: dropped.
    assert_eq!(rels.len(), 1);
    assert_eq!(rels[0].title, "Good");
    // `size` fell back to its default; `seeders` was optional -> empty -> None.
    assert_eq!(rels[0].size_bytes, Some(2 * 1024 * 1024 * 1024));
    assert_eq!(rels[0].seeders, None);
    assert_eq!(rels[0].grabs, Some(7));
}

#[test]
fn parse_html_case_switch_selects_category() {
    let def = build_def(
        r#"
id: t
name: T
caps:
  categorymappings:
    - {id: "1", cat: "Movies/HD"}
search:
  rows:
    selector: "tr.r"
  fields:
    title:
      selector: "td.title"
    category:
      case:
        "td.hd": "1"
        "*": "9999"
"#,
    );
    let cfg = cfg("https://x/");
    let body = r#"
          <table>
            <tr class="r"><td class="title">A</td><td class="hd">HD</td></tr>
            <tr class="r"><td class="title">B</td></tr>
          </table>
        "#;
    let rels = parse_html(&def, &cfg, body).unwrap();
    // Row A hits the `td.hd` case -> id 1 -> Movies/HD (2040).
    assert_eq!(rels[0].categories, vec![2040]);
    // Row B hits `*` -> id 9999, unmapped -> no categories.
    assert!(rels[1].categories.is_empty());
}

#[test]
fn parse_html_without_rows_selector_errors() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  rows: {}
"#,
    );
    let err = parse_html(&def, &cfg("https://x/"), "<html></html>").unwrap_err();
    assert!(err.to_string().contains("no rows selector"), "{err}");
}

#[test]
fn a_field_with_no_selector_reads_the_row_and_remove_strips_descendants() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  rows:
    selector: "td.name"
  fields:
    title:
      remove: "span.tag"
    guid: {}
"#,
    );
    let body = r#"<table><tr><td class="name">Cool Movie <span class="tag">FREELEECH</span></td></tr></table>"#;
    let rels = parse_html(&def, &cfg("https://x/"), body).unwrap();
    assert_eq!(rels.len(), 1);
    assert_eq!(rels[0].title, "Cool Movie");
    assert_eq!(rels[0].guid, "Cool Movie FREELEECH");
}

#[test]
fn a_size_cell_that_also_holds_the_seeders_still_reads_as_the_size() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  rows:
    selector: "tr:has(a[href^=\"/torrent/\"])"
  fields:
    title:
      selector: td[class^="coll-1"] a[href^="/torrent/"]
    details:
      selector: td[class^="coll-1"] a[href^="/torrent/"]
      attribute: href
    seeders:
      selector: td[class^="coll-2"]
    size:
      selector: td[class^="coll-4"]
"#,
    );
    let body = r#"<table><tr>
            <td class="coll-1 name"><a href="/torrent/1/Some-Movie-2020/">Some Movie 2020</a></td>
            <td class="coll-2 seeds">812</td>
            <td class="coll-3 leeches">40</td>
            <td class="coll-4 size mob-uploader">1.4 GB<span class="seeds">812</span></td>
        </tr></table>"#;

    let rels = parse_html(&def, &cfg("https://x/"), body).unwrap();

    assert_eq!(rels[0].size_bytes, Some(1_503_238_553));
    assert_eq!(rels[0].seeders, Some(812));
}
