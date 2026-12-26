use super::super::test_support::{cfg, rows_def, search_def};
use super::*;

fn read(rows: &str, fields: &str, body: &str) -> Vec<Release> {
    parse_json(&rows_def(rows, fields), &cfg("https://x/"), body).unwrap()
}

#[test]
fn parse_json_dotted_paths_and_scalars() {
    let rels = read(
        "{selector: $.data.torrents}",
        r#"
    title: {selector: name}
    size: {selector: size}
    seeders: {selector: seeders}
"#,
        r#"{"data":{"torrents":[
          {"name":"Rel One 1080p","size":123456,"seeders":42},
          {"name":"Rel Two 720p","size":999,"seeders":1}
        ]}}"#,
    );

    assert_eq!(rels.len(), 2);
    assert_eq!(rels[0].title, "Rel One 1080p");
    assert_eq!(rels[0].size_bytes, Some(123456));
    assert_eq!(rels[0].seeders, Some(42));
    assert_eq!(rels[1].seeders, Some(1));
}

#[test]
fn a_rows_selector_that_names_a_single_object_is_one_row() {
    let titles = titles_of("{selector: result}", r#"{"result":{"n":"Solo 1080p"}}"#);

    assert_eq!(titles, ["Solo 1080p"]);
}

#[test]
fn a_json_case_compares_the_value_its_selector_reads() {
    let rels = read(
        "{selector: items}",
        r#"
    title: {selector: name}
    downloadvolumefactor: {selector: freeleech, case: {0%: 1, 100%: 0, "*": 0.5}}
    uploadvolumefactor: {selector: double_upload, case: {False: 1, True: 2}}
"#,
        r#"{"items":[
        {"name":"A","freeleech":"100%","double_upload":true},
        {"name":"B","freeleech":"25%","double_upload":false},
        {"name":"C","double_upload":"unheard of"}
    ]}"#,
    );

    let factors: Vec<_> = rels
        .iter()
        .map(|release| (release.download_volume_factor, release.upload_volume_factor))
        .collect();

    assert_eq!(
        factors,
        [(Some(0.0), Some(2.0)), (Some(0.5), Some(1.0)), (None, None)]
    );
}

#[test]
fn parse_json_missing_rows_returns_empty() {
    assert!(titles_of("{selector: $.nope}", r#"{"data":1}"#).is_empty());
}

#[test]
fn a_json_field_with_no_selector_reads_the_whole_row() {
    let rels = read(
        "{selector: items}",
        "    title: {}",
        r#"{"items":["Rel One 1080p","Rel Two 720p"]}"#,
    );

    assert_eq!(rels.len(), 2);
    assert_eq!(rels[0].title, "Rel One 1080p");
    assert_eq!(rels[1].title, "Rel Two 720p");
}

#[test]
fn a_json_row_with_no_title_is_dropped_and_a_missing_field_is_left_empty() {
    let rels = read(
        "{selector: items}",
        r#"
    title: {selector: name}
    size: {selector: size, default: 3 GB}
    seeders: {selector: seeders, optional: true}
    grabs: {selector: grabs}
"#,
        r#"{"items":[{"name":"Good","grabs":7},{"name":"NoGrabs"},{"grabs":3}]}"#,
    );

    assert_eq!(rels.len(), 2);
    assert_eq!(rels[1].grabs, None);
    assert_eq!(rels[0].title, "Good");
    assert_eq!(rels[0].size_bytes, Some(3 * 1024 * 1024 * 1024));
    assert_eq!(rels[0].seeders, None);
    assert_eq!(rels[0].grabs, Some(7));
}

#[test]
fn rows_attribute_expands_sub_arrays_with_parent_traversal() {
    let rels = read(
        "{selector: data.movies, attribute: torrents}",
        r#"
    title: {selector: ..title}
    year: {selector: ..year}
    quality: {selector: quality}
    seeders: {selector: seeds}
"#,
        r#"{"data":{"movies":[
          {"title":"Film A","year":2024,"torrents":[
            {"quality":"1080p","seeds":10},
            {"quality":"2160p","seeds":5}
          ]},
          {"title":"Film B","year":2023,"torrents":[
            {"quality":"720p","seeds":1}
          ]}
        ]}}"#,
    );

    assert_eq!(rels.len(), 3);
    assert_eq!(rels[0].title, "Film A");
    assert_eq!(rels[0].seeders, Some(10));
    assert_eq!(rels[1].seeders, Some(5));
    assert_eq!(rels[2].title, "Film B");
    assert_eq!(rels[2].seeders, Some(1));
}

fn titles_of(rows: &str, body: &str) -> Vec<String> {
    let rels = read(rows, "    title: {selector: n, optional: true}", body);
    rels.into_iter().map(|release| release.title).collect()
}

#[test]
fn an_attribute_that_holds_a_single_object_is_one_row() {
    let titles = titles_of(
        "{selector: items, attribute: file}",
        r#"{"items":[{"file":{"n":"A"}},{"n":"no file"}]}"#,
    );

    assert_eq!(titles, ["A"]);
}

#[test]
fn an_answer_that_is_not_json_is_an_error() {
    let def = search_def("  rows: {selector: a}");

    assert!(parse_json(&def, &cfg("https://x/"), "<html>").is_err());
}

#[test]
fn a_definition_with_no_rows_selector_is_an_error() {
    let refused = parse_json(&search_def("  rows: {}"), &cfg("https://x/"), "{}").unwrap_err();

    assert_eq!(refused.to_string(), "definition has no rows selector");
}

#[test]
fn a_parent_path_reads_the_expanded_element_and_nothing_without_one() {
    let title = |rows: &str| {
        let fields = "    title: {selector: '..', default: none}";
        read(rows, fields, r#"{"items":[{"a":[1]}]}"#)[0]
            .title
            .clone()
    };

    assert_eq!(title("{selector: items, attribute: a}"), r#"{"a":[1]}"#);
    assert_eq!(title("{selector: items}"), "none");
}
