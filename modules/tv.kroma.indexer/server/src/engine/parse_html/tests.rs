use super::super::test_support::{cfg, rows_def, search_def};
use super::*;

fn read(rows: &str, fields: &str, body: &str) -> Vec<Release> {
    parse_html(&rows_def(rows, fields), &cfg("https://site.to/"), body).unwrap()
}

#[test]
fn parse_html_extracts_rows() {
    let rels = read(
        "{selector: table.results tr.torrent}",
        r#"
    title: {selector: td.name a}
    details: {selector: td.name a, attribute: href}
    download: {selector: td.name a, attribute: href}
    size: {selector: td.size}
    seeders: {selector: td.seeders}
    category: {text: 100}
"#,
        r#"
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
        "#,
    );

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
fn an_html_row_with_no_title_is_dropped_and_a_missing_field_is_left_empty() {
    let rels = read(
        "{selector: tr.r}",
        r#"
    title: {selector: td.title}
    size: {selector: td.size, default: 2 GB}
    seeders: {selector: td.seeders, optional: true}
    grabs: {selector: td.grabs}
"#,
        r#"
          <table>
            <tr class="r"><td class="title">Good</td><td class="grabs">7</td></tr>
            <tr class="r"><td class="title">NoGrabs</td><td class="size"> </td></tr>
            <tr class="r"><td class="grabs">3</td></tr>
          </table>
        "#,
    );

    assert_eq!(rels.len(), 2);
    assert_eq!(rels[0].title, "Good");
    assert_eq!(rels[0].size_bytes, Some(2 * 1024 * 1024 * 1024));
    assert_eq!(rels[0].seeders, None);
    assert_eq!(rels[0].grabs, Some(7));
    assert_eq!(rels[1].size_bytes, Some(2 * 1024 * 1024 * 1024));
    assert_eq!(rels[1].grabs, None);
}

#[test]
fn a_row_whose_required_title_or_download_is_missing_is_no_release() {
    let rels = read(
        "{selector: tr}",
        r#"
    name: {selector: a.name}
    title: {text: "{{ .Result.name }}"}
    download: {selector: a.dl, attribute: href}
"#,
        r#"<table>
        <tr><td><a class="name">Kept</a><a class="dl" href="/1">get</a></td></tr>
        <tr><td><a class="name">Nothing to download</a></td></tr>
        <tr><td><a class="dl" href="/2">No name</a></td></tr>
    </table>"#,
    );

    assert_eq!(rels.len(), 1);
    assert_eq!(rels[0].title, "Kept");
}

#[test]
fn a_case_is_read_from_the_element_the_field_selects_that_element_included() {
    let rels = read(
        "{selector: tr}",
        r#"
    title: {selector: td.title}
    category:
      selector: span.badge
      case:
        'span.badge:contains("Films")': 100
        'i.tv': 200
    downloadvolumefactor:
      case: {tr.free: 0, "*": 1}
"#,
        r#"<table>
        <tr class="free"><td class="title">A<i class="tv"></i></td>
            <td><span class="badge">Films</span></td></tr>
        <tr><td class="title">B</td><td><span class="badge"><i class="tv"></i></span></td></tr>
    </table>"#,
    );

    assert_eq!(rels[0].categories, [2040]);
    assert_eq!(rels[0].download_volume_factor, Some(0.0));
    assert_eq!(rels[1].categories, [5040]);
    assert_eq!(rels[1].download_volume_factor, Some(1.0));
}

#[test]
fn a_selector_that_starts_at_the_root_reads_the_whole_page() {
    let rels = read(
        "{selector: tr}",
        r#"
    title: {selector: ":root h1"}
    imdbid: {selector: ":root h2", optional: true}
"#,
        "<h1>The film of this page</h1><table><tr><td>1080p</td></tr></table>",
    );

    assert_eq!(rels[0].title, "The film of this page");
    assert_eq!(rels[0].imdb_id, None);
}

#[test]
fn parse_html_case_switch_selects_category() {
    let rels = read(
        "{selector: tr.r}",
        r#"
    title: {selector: td.title}
    category: {case: {td.hd: 100, "*": 9999}}
"#,
        r#"
          <table>
            <tr class="r"><td class="title">A</td><td class="hd">HD</td></tr>
            <tr class="r"><td class="title">B</td></tr>
          </table>
        "#,
    );

    assert_eq!(rels[0].categories, vec![2040]);
    assert!(rels[1].categories.is_empty());
}

#[test]
fn parse_html_without_rows_selector_errors() {
    let def = search_def("  rows: {}");

    let err = parse_html(&def, &cfg("https://x/"), "<html></html>").unwrap_err();

    assert!(err.to_string().contains("no rows selector"), "{err}");
}

#[test]
fn a_field_with_no_selector_reads_the_row_and_remove_strips_descendants() {
    let rels = read(
        "{selector: td.name}",
        "    title: {remove: span.tag}\n    guid: {}",
        r#"<table><tr><td class="name">Cool Movie <span class="tag">FREELEECH</span></td></tr></table>"#,
    );

    assert_eq!(rels.len(), 1);
    assert_eq!(rels[0].title, "Cool Movie");
    assert_eq!(rels[0].guid, "Cool Movie FREELEECH");
}

#[test]
fn a_size_cell_that_also_holds_the_seeders_still_reads_as_the_size() {
    let rels = read(
        r#"{selector: 'tr:has(a[href^="/torrent/"])'}"#,
        r#"
    title: {selector: 'td[class^="coll-1"] a[href^="/torrent/"]'}
    details: {selector: 'td[class^="coll-1"] a[href^="/torrent/"]', attribute: href}
    seeders: {selector: 'td[class^="coll-2"]'}
    size: {selector: 'td[class^="coll-4"]'}
"#,
        r#"<table><tr>
            <td class="coll-1 name"><a href="/torrent/1/Some-Movie-2020/">Some Movie 2020</a></td>
            <td class="coll-2 seeds">812</td>
            <td class="coll-3 leeches">40</td>
            <td class="coll-4 size mob-uploader">1.4 GB<span class="seeds">812</span></td>
        </tr></table>"#,
    );

    assert_eq!(rels[0].size_bytes, Some(1_503_238_553));
    assert_eq!(rels[0].seeders, Some(812));
}
