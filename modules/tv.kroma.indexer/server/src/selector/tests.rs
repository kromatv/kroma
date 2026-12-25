use super::*;

const DOC: &str = r#"
      <table class="results">
        <tr class="torrent">
          <td class="name"><a href="/t/1">Cool Movie 2020 <span class="tag">FREELEECH</span></a></td>
          <td class="size">1.5 GB</td>
        </tr>
        <tr class="torrent">
          <td class="name"><a href="/t/2">Other Show</a></td>
          <td class="size">700 MB</td>
        </tr>
      </table>
    "#;

#[test]
fn a_selector_that_starts_like_a_path_is_xpath() {
    for xpath in ["/html/body", "//tr", "./td", " (//tr)[1]", "(/html)"] {
        assert!(is_xpath(xpath), "{xpath}");
    }
    for css in ["tr.torrent", ".name", "(td)"] {
        assert!(!is_xpath(css), "{css}");
    }
}

#[test]
fn selects_rows_and_text() {
    let doc = parse_document(DOC);
    let root = doc.root_element();
    let rows = select_all(root, "table.results tr.torrent");
    assert_eq!(rows.len(), 2);
    let name = select_first(rows[0], "td.name a").unwrap();
    assert_eq!(element_text(name), "Cool Movie 2020 FREELEECH");
    assert_eq!(element_attr(name, "href").as_deref(), Some("/t/1"));
}

#[test]
fn remove_subtree_from_text() {
    let doc = parse_document(DOC);
    let root = doc.root_element();
    let rows = select_all(root, "tr.torrent");
    let name = select_first(rows[0], "td.name a").unwrap();
    assert_eq!(element_text_removing(name, "span.tag"), "Cool Movie 2020");
}

#[test]
fn contains_emulation() {
    let doc = parse_document(DOC);
    let root = doc.root_element();
    // Only the row whose text contains "Cool" should match.
    let rows = select_all(root, "tr.torrent:contains(\"Cool\")");
    assert_eq!(rows.len(), 1);
    assert!(element_text(rows[0]).contains("Cool Movie"));
}

#[test]
fn bare_contains_matches_any_element() {
    // A selector that is ONLY `:contains(...)` (Cardigann login-error /
    // freeleech checks) must still match - the empty cleaned selector used
    // to fail to parse and silently match nothing.
    let doc = parse_document("<html><body>invalid api key</body></html>");
    let root = doc.root_element();
    assert!(select_first(root, ":contains(\"invalid api key\")").is_some());
    assert!(select_first(root, ":contains(\"not present here\")").is_none());
}

#[test]
fn a_selector_the_engine_rejects_is_retried_without_its_has_group() {
    let doc = parse_document(DOC);
    let root = doc.root_element();
    assert!(
        Selector::parse("tr.torrent:has(td:bogus)").is_err(),
        "fixture is no longer rejected"
    );
    assert_eq!(select_all(root, "tr.torrent:has(td:bogus)").len(), 2);
}

#[test]
fn a_selector_neither_attempt_can_parse_matches_nothing() {
    let doc = parse_document(DOC);
    let root = doc.root_element();
    assert!(select_all(root, "tr:bogus-pseudo").is_empty());
    assert!(select_first(root, "tr[[").is_none());
}
