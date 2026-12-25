use super::super::test_support::{build_def, cfg};
use super::*;

#[test]
fn build_requests_get_movie_with_imdb_and_categories() {
    let def = build_def(
        r#"
id: t
name: T
caps:
  categorymappings:
    - {id: "42", cat: "Movies/HD"}
  modes:
    search: [q]
    movie-search: [q, imdbid, tmdbid]
search:
  paths:
    - path: "/search?q={{ .Keywords }}"
      inputs:
        cat: "{{ join .Categories \",\" }}"
  inputs:
    imdb: "{{ .Query.IMDBID }}"
  rows:
    selector: "tr"
"#,
    );
    let cfg = cfg("https://site.to/");
    let q = Query::Movie {
        tmdb_id: None,
        imdb_id: Some("tt0133093".into()),
        title: "The Matrix".into(),
        year: Some(1999),
    };
    let reqs = build_requests(&def, &cfg, &q, &[2000]);
    assert_eq!(reqs.len(), 1);
    assert_eq!(reqs[0].url, "https://site.to/search?q=The%20Matrix%201999");
    assert_eq!(reqs[0].method, "get");
    assert_eq!(reqs[0].response_kind, "html");
    assert!(reqs[0]
        .inputs
        .contains(&("imdb".to_string(), "tt0133093".to_string())));
    assert!(reqs[0]
        .inputs
        .contains(&("cat".to_string(), "42".to_string())));
}

#[test]
fn build_requests_post_json_path() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  paths:
    - path: /api
      method: POST
      response:
        type: json
  rows:
    selector: "$.rows"
"#,
    );
    let reqs = build_requests(
        &def,
        &cfg("https://api.x/"),
        &Query::Text { query: "hi".into() },
        &[],
    );
    assert_eq!(reqs.len(), 1);
    assert_eq!(reqs[0].url, "https://api.x/api");
    assert_eq!(reqs[0].method, "post");
    assert_eq!(reqs[0].response_kind, "json");
}

#[test]
fn build_requests_encodes_keywords_in_a_path_segment() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  paths:
    - path: "/sort-search/{{ .Keywords }}/time/desc/1/"
  rows:
    selector: "tr"
"#,
    );
    let q = Query::Movie {
        tmdb_id: None,
        imdb_id: None,
        title: "The Matrix".into(),
        year: Some(1999),
    };
    let reqs = build_requests(&def, &cfg("https://1337x.to"), &q, &[]);
    assert_eq!(reqs.len(), 1);
    assert_eq!(
        reqs[0].url,
        "https://1337x.to/sort-search/The%20Matrix%201999/time/desc/1/"
    );
}

fn inputs_of(search: &str) -> Vec<Vec<(String, String)>> {
    let def = build_def(&format!(
        r#"
id: t
name: T
caps:
  categorymappings:
    - {{id: 7, cat: Movies/HD}}
    - {{id: 9, cat: Movies/SD}}
search:
  rows: {{selector: tr}}
{search}"#
    ));
    let query = Query::Text { query: "hi".into() };
    build_requests(&def, &cfg("https://x.to/"), &query, &[2000])
        .into_iter()
        .map(|request| request.inputs)
        .collect()
}

fn sent(inputs: &[(&str, &str)]) -> Vec<(String, String)> {
    inputs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

#[test]
fn a_raw_input_is_the_piece_of_query_string_it_writes() {
    let inputs = inputs_of(
        r#"
  paths: [{path: a}]
  inputs:
    $raw: "{{ range .Categories }}&c[]={{.}}{{ end }}&all"
    q: "{{ .Keywords }}"
"#,
    );

    assert_eq!(
        inputs,
        [sent(&[
            ("c[]", "7"),
            ("c[]", "9"),
            ("all", ""),
            ("q", "hi")
        ])]
    );
}

#[test]
fn an_input_with_nothing_in_it_is_left_out_unless_the_definition_wants_it() {
    let search = r#"
  paths: [{path: a}]
  inputs: {q: "{{ .Keywords }}", imdb: "{{ .Query.IMDBID }}"}
"#;

    let usual = inputs_of(search);
    let wanted = inputs_of(&format!("{search}  allowEmptyInputs: true\n"));

    assert_eq!(usual, [sent(&[("q", "hi")])]);
    assert_eq!(wanted, [sent(&[("q", "hi"), ("imdb", "")])]);
}

#[test]
fn a_path_that_does_not_inherit_sends_its_own_inputs_alone() {
    let inputs = inputs_of(
        r#"
  paths:
    - {path: a, inputs: {page: 1}}
    - {path: b, inheritinputs: true, inputs: {page: 2}}
    - {path: c, inheritinputs: false, inputs: {page: 3}}
  inputs: {sort: date}
"#,
    );

    assert_eq!(
        inputs,
        [
            sent(&[("sort", "date"), ("page", "1")]),
            sent(&[("sort", "date"), ("page", "2")]),
            sent(&[("page", "3")]),
        ]
    );
}

#[test]
fn only_the_query_of_a_path_is_written_in_the_encoding_of_the_tracker() {
    let latin = TextEncoding::named("iso-8859-1");

    assert_eq!(query_encoded("https://x.to/é", latin), "https://x.to/é");
    assert_eq!(
        query_encoded("https://x.to/é?q=é&w=д%20", latin),
        "https://x.to/é?q=%E9&w=%26%231076%3B%20"
    );
}

#[test]
fn build_requests_post_inputs_keep_raw_values() {
    let def = build_def(
        r#"
id: t
name: T
caps: {}
search:
  paths:
    - path: /api
      method: POST
      inputs:
        q: "{{ .Keywords }}"
  rows:
    selector: "$.rows"
"#,
    );
    let q = Query::Text {
        query: "The Matrix".into(),
    };
    let reqs = build_requests(&def, &cfg("https://api.x/"), &q, &[]);
    assert_eq!(reqs[0].url, "https://api.x/api");
    assert!(reqs[0]
        .inputs
        .contains(&("q".to_string(), "The Matrix".to_string())));
}
