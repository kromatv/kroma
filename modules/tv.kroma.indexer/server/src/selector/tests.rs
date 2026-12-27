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
    let rows = select_all(root, "tr.torrent:contains(\"Cool\")");
    assert_eq!(rows.len(), 1);
    assert!(element_text(rows[0]).contains("Cool Movie"));
}

#[test]
fn bare_contains_matches_any_element() {
    let doc = parse_document("<html><body>invalid api key</body></html>");
    let root = doc.root_element();
    assert!(select_first(root, ":contains(\"invalid api key\")").is_some());
    assert!(select_first(root, ":contains(\"not present here\")").is_none());
}

#[test]
fn a_selector_that_cannot_be_read_matches_nothing() {
    let doc = parse_document(DOC);
    let root = doc.root_element();

    for unreadable in [
        "tr:bogus-pseudo",
        "tr:bogus(1)",
        "tr[[",
        "",
        "td:contains(GB",
        r#":contains("GB"), tr:bogus"#,
        r#"> , :contains("GB")"#,
    ] {
        assert!(select_all(root, unreadable).is_empty(), "{unreadable}");
    }
}

const PAGE: &str = r#"
    <div id="page">
        <h1>Latest</h1>
        <ul class="links"><li id="nav"><a href="/x">Download page</a></li></ul>
        <ul>
            <li id="one"><b>Alpha</b><i>1.4&nbsp;GB</i><a href="/1">Download</a></li>
            <li id="two"><b>Beta</b><i>700&nbsp;MB</i><a href="/2">Wait</a></li>
            <li id="three"><b>You're "in" (really)</b><i>free</i></li>
        </ul>
        <p id="error" class="login,failed">Wrong password</p>
    </div>"#;

#[track_caller]
fn picks(selector: &str, expected: &[&str]) {
    let doc = parse_document(PAGE);

    let picked: Vec<_> = select_all(doc.root_element(), selector)
        .into_iter()
        .map(|el| el.attr("id").unwrap_or(el.value().name()))
        .collect();

    assert_eq!(picked, expected, "{selector}");
}

#[test]
fn an_element_is_picked_by_a_text_inside_not_or_has() {
    picks(r#"li:has(a:contains("Download"))"#, &["nav", "one"]);
    picks(r#"li:not(:contains("Download"))"#, &["two", "three"]);
    picks(r#"li:has(a):not(:has(a:contains("Download")))"#, &["two"]);
    picks(
        r#"ul:has(> li > b:contains("Beta")) > li:has(a)"#,
        &["one", "two"],
    );
    picks(r#"ul:has(> b:contains("Beta"))"#, &[]);
    picks(
        r#"ul:has(li:has(a[href="/2"])) > li"#,
        &["one", "two", "three"],
    );
    picks(r#"li:has(ul li b:contains("Alpha"))"#, &[]);
}

#[test]
fn the_text_is_asked_of_the_element_it_is_written_on() {
    picks(r#"li:contains("Alpha") i"#, &["i"]);
    picks(r#"li:contains("Alpha") > a"#, &["a"]);
    picks(r#"li > b:contains("Download")"#, &[]);
    picks(r#"li:contains("Alpha") + li"#, &["two"]);
    picks(r#"li:contains("Alpha") ~ li"#, &["two", "three"]);
    picks(r#"li:contains("Beta") + li + li"#, &[]);
    picks(r#"h1:contains("Latest")~p"#, &["error"]);
}

#[test]
fn each_selector_of_a_list_asks_for_its_own_text() {
    picks(
        r#"li:contains("Alpha"), p:contains("Wrong")"#,
        &["one", "error"],
    );
    picks(r#"li:contains("x, y"), h1"#, &["h1"]);
}

#[test]
fn every_text_of_a_selector_is_asked_for() {
    picks(r#"li:contains("Alpha"):contains("GB")"#, &["one"]);
    picks(r#"li:contains("Alpha"):contains("MB")"#, &[]);
}

#[test]
fn a_text_is_written_bare_quoted_or_escaped() {
    picks("li:contains(Beta)", &["two"]);
    picks("li:contains('Beta')", &["two"]);
    picks(r#"li:contains("")"#, &["nav", "one", "two", "three"]);
    picks(r"i:contains(\00a0GB), i:contains(\00a0 MB)", &["i", "i"]);
    picks(r#"li:contains("You're \"in\" (really)")"#, &["three"]);
    picks(r#"li:contains("(really)"):has(b)"#, &["three"]);
    picks(r"p:contains(Wrong\9 password)", &["error"]);
}

#[test]
fn an_escaped_comma_is_part_of_a_name() {
    picks(r#".login\,failed:contains("Wrong")"#, &["error"]);
}

#[test]
fn a_pseudo_class_of_css_stays_with_the_css() {
    picks(
        r#"ul:not(.links) > li:nth-child(2):contains("Beta")"#,
        &["two"],
    );
    picks(r#"li:has(a[href="/1"]):contains("Alpha")"#, &["one"]);
    picks(r#"li a[href="/x"]:contains("page")"#, &["a"]);
}

#[test]
fn an_element_is_found_before_what_it_holds_when_the_selector_names_it() {
    let doc = parse_document(PAGE);
    let page = select_first(doc.root_element(), "#page").unwrap();
    let id_of = |sel: &str| find(page, sel).and_then(|el| el.attr("id"));

    assert_eq!(id_of(r#"div:contains("Beta")"#), Some("page"));
    assert_eq!(id_of(r#"li:contains("Beta")"#), Some("two"));
    assert_eq!(id_of(":root div"), Some("page"));
    assert_eq!(id_of("table"), None);
}
