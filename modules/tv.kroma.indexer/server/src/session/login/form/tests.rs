use super::*;

fn login(yaml: &str) -> Login {
    serde_yaml::from_str(yaml).unwrap()
}

fn fields(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

const PAGE: &str = r#"
  <form id="search" action="/search"><input name="q"></form>
  <form id="login" action="/user/login" method="post">
    <input type="hidden" name="csrf" value="tok123">
    <input type="text" name="username" value="">
    <input type="submit" value="Go">
  </form>
  <span id="token" data-token="fresh">shown</span>
"#;

#[test]
fn the_named_form_gives_its_action_and_its_named_inputs() {
    let login = login("form: form#login");

    let form = filled_form(PAGE, &login, &Context::default());

    assert_eq!(form.action.as_deref(), Some("/user/login"));
    assert_eq!(form.fields, fields(&[("csrf", "tok123"), ("username", "")]));
}

#[test]
fn a_form_selector_that_matches_nothing_falls_back_to_the_first_form() {
    let login = login("form: form#gone");

    let form = filled_form(PAGE, &login, &Context::default());

    assert_eq!(form.action.as_deref(), Some("/search"));
}

#[test]
fn a_page_without_a_form_sends_only_the_definitions_inputs() {
    let login = login("inputs: {username: alice}");

    let form = filled_form("<p>closed</p>", &login, &Context::default());

    assert_eq!(form.action, None);
    assert_eq!(form.fields, fields(&[("username", "alice")]));
}

#[test]
fn a_form_with_an_empty_action_names_none() {
    let form = filled_form(
        r#"<form action=""></form>"#,
        &login("{}"),
        &Context::default(),
    );

    assert_eq!(form.action, None);
}

#[test]
fn a_value_named_by_a_selector_replaces_the_one_in_the_form() {
    let login = login(
        "\
form: form#login
selectorinputs:
  csrf: {selector: 'span#token', attribute: data-token}
  label: {selector: 'span#token'}
  gone: {selector: 'span#gone'}
  unset: {attribute: value}
",
    );

    let form = filled_form(PAGE, &login, &Context::default());

    assert_eq!(
        form.fields,
        fields(&[("csrf", "fresh"), ("username", ""), ("label", "shown")])
    );
}

#[test]
fn an_input_of_the_definition_wins_over_the_page() {
    let login = login(
        "\
form: form#login
selectorinputs: {csrf: {selector: 'span#token'}}
inputs: {csrf: pinned, username: '{{ .Keywords }}'}
",
    );
    let ctx = Context {
        keywords: "alice".into(),
        ..Context::default()
    };

    let form = filled_form(PAGE, &login, &ctx);

    assert_eq!(
        form.fields,
        fields(&[("csrf", "pinned"), ("username", "alice")])
    );
}
