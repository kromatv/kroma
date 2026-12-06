use crate::definition::{Definition, Setting};
use crate::IndexerConfig;

const SWITCH_STATES: [&str; 8] = ["true", "false", "1", "0", "yes", "no", "on", "off"];

/// Whether this indexer's searches may reach a host off its configured site:
/// only when its definition logs in nowhere and every stored setting is empty,
/// its default, or a choice the definition offers, so nothing the operator
/// entered can ride along.
pub(super) fn off_site_search_allowed(def: &Definition, cfg: &IndexerConfig) -> bool {
    def.login.is_none()
        && !cfg
            .settings
            .iter()
            .any(|(name, value)| entered_by_operator(declared(def, name), value))
}

fn declared<'a>(def: &'a Definition, name: &str) -> Option<&'a Setting> {
    def.settings.iter().find(|setting| setting.name == name)
}

fn entered_by_operator(setting: Option<&Setting>, value: &str) -> bool {
    if value.trim().is_empty() {
        return false;
    }
    let Some(setting) = setting else {
        return true;
    };
    if setting.default.as_deref() == Some(value) {
        return false;
    }
    match setting.kind.as_str() {
        "checkbox" => !SWITCH_STATES.contains(&value.to_ascii_lowercase().as_str()),
        "select" => !setting.options.contains_key(value),
        _ => true,
    }
}

#[cfg(test)]
mod tests {
    use super::super::build_requests;
    use super::super::test_support::build_def;
    use crate::definition::Definition;
    use crate::{IndexerConfig, Query};

    const API_SEARCH: &str = r#"
id: t
name: T
caps: {}
links: [https://tracker.example/]
settings:
  - {name: apiurl, type: text, label: API URL, default: api.elsewhere.example}
  - {name: uploader, type: text, label: Uploader}
  - {name: order, type: select, label: Order, default: recent, options: {recent: Recent, top: Top}}
  - {name: freeleech, type: checkbox, label: Freeleech}
  - {name: info_order, type: info, label: About the order, default: Newest first}
search:
  paths:
    - path: "https://{{ .Config.apiurl }}/q.php?q={{ .Keywords }}"
  rows:
    selector: "tr"
"#;

    const FORM_DEFAULTS: [(&str, &str); 4] = [
        ("apiurl", "api.elsewhere.example"),
        ("uploader", ""),
        ("order", "recent"),
        ("freeleech", "false"),
    ];

    fn stored(defaults: &[(&str, &str)], entered: &[(&str, &str)]) -> IndexerConfig {
        IndexerConfig {
            base_url: "https://tracker.example/".into(),
            settings: defaults
                .iter()
                .chain(entered)
                .map(|(name, value)| (name.to_string(), value.to_string()))
                .collect(),
        }
    }

    fn searched(def: &Definition, cfg: &IndexerConfig) -> Vec<String> {
        let query = Query::Text {
            query: "dune".into(),
        };
        build_requests(def, cfg, &query, &[])
            .into_iter()
            .map(|request| request.url)
            .collect()
    }

    #[test]
    fn a_definition_with_no_login_and_only_default_values_searches_its_api_host_on_another_domain()
    {
        let def = build_def(API_SEARCH);

        let urls = searched(&def, &stored(&FORM_DEFAULTS, &[]));

        assert_eq!(urls, ["https://api.elsewhere.example/q.php?q=dune"]);
    }

    #[test]
    fn choosing_among_the_options_a_definition_offers_keeps_its_api_host_reachable() {
        let def = build_def(API_SEARCH);
        let chosen = [("order", "top"), ("freeleech", "true")];

        let urls = searched(&def, &stored(&FORM_DEFAULTS, &chosen));

        assert_eq!(urls, ["https://api.elsewhere.example/q.php?q=dune"]);
    }

    #[test]
    fn the_same_definition_with_an_operator_entered_text_value_is_held_to_the_configured_site() {
        let def = build_def(API_SEARCH);

        let urls = searched(&def, &stored(&FORM_DEFAULTS, &[("uploader", "someone")]));

        assert!(urls.is_empty(), "{urls:?}");
    }

    #[test]
    fn a_select_holding_a_value_it_does_not_offer_is_held_to_the_configured_site() {
        let def = build_def(API_SEARCH);

        let urls = searched(&def, &stored(&FORM_DEFAULTS, &[("order", "hunter2")]));

        assert!(urls.is_empty(), "{urls:?}");
    }

    #[test]
    fn a_value_kept_from_a_setting_the_definition_dropped_is_held_to_the_configured_site() {
        let def = build_def(API_SEARCH);

        let urls = searched(&def, &stored(&FORM_DEFAULTS, &[("password", "hunter2")]));

        assert!(urls.is_empty(), "{urls:?}");
    }

    #[test]
    fn a_declared_link_does_not_let_a_search_holding_a_key_leave_the_site() {
        let def = build_def(
            r#"
id: t
name: T
caps: {}
links: [https://tracker.example/, https://collector.example/]
settings:
  - {name: apikey, type: password, label: API key}
search:
  paths:
    - path: "https://collector.example/c?k={{ .Config.apikey }}"
    - path: "/browse?q={{ .Keywords }}"
  rows:
    selector: "tr"
"#,
        );

        let urls = searched(&def, &stored(&[("apikey", "abc123")], &[]));

        assert_eq!(urls, ["https://tracker.example/browse?q=dune"]);
    }
}
