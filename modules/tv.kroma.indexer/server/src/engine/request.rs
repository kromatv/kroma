use crate::category;
use crate::context::{Context, Value};
use crate::definition::{Definition, SearchPath, TextEncoding};
use crate::template;
use crate::{filters, IndexerConfig, Query};

use super::base_context;
use super::off_site_search::off_site_search_allowed;
use super::on_site::on_site;
use super::query_attributes::{query_attributes, sends_episode_inputs};
use super::url::join_url;

/// One prepared search request against the tracker.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SearchRequest {
    pub url: String,
    // `GET` (default) or `POST`.
    pub method: String,
    // Query params (GET) or form fields (POST), already rendered.
    pub inputs: Vec<(String, String)>,
    // `html` (default) | `json` | `xml`.
    pub response_kind: String,
}

/// Build the ordered list of requests to run for `query`, restricted to the
/// wanted Newznab categories.
pub fn build_requests(
    def: &Definition,
    cfg: &IndexerConfig,
    query: &Query,
    wanted_cats: &[u32],
) -> Vec<SearchRequest> {
    let mut ctx = query_context(def, cfg, query);
    ctx.categories = category::tracker_ids_for(def, wanted_cats);

    // The base link can itself be a template (`{{ .Config.apiurl }}` on
    // API/private trackers whose site URL is a user setting); render it and
    // expose the resolved value as `.Config.sitelink`.
    let base = template::render(&cfg.base_url, &ctx);
    ctx.config
        .insert("sitelink".to_string(), Value::Str(base.clone()));

    let requests: Vec<SearchRequest> = def
        .search
        .paths
        .iter()
        .map(|path| {
            let url = join_url(&base, &template::render(&path.path, &ctx));
            let url = query_encoded(&url, def.encoding);
            request_at(url, path, inputs_for(def, path, &ctx))
        })
        .collect();
    if off_site_search_allowed(def, cfg) {
        return requests;
    }
    on_site_only(requests, &base, &def.name)
}

fn query_context(def: &Definition, cfg: &IndexerConfig, query: &Query) -> Context {
    let mut ctx = base_context(def, cfg);
    ctx.query = query_attributes(query);
    ctx.keywords = if sends_episode_inputs(def) {
        query.title()
    } else {
        query.keywords()
    };
    ctx.keywords = filters::apply(&ctx.keywords, &def.search.keywordsfilters, &ctx);
    ctx.query
        .insert("Keywords".to_string(), ctx.keywords.clone());
    ctx
}

// A browser writes the path of a link in UTF-8, and only its query in the
// page's own encoding.
fn query_encoded(url: &str, encoding: TextEncoding) -> String {
    let Some((path, query)) = url.split_once('?') else {
        return url.to_string();
    };
    let query: String = query
        .chars()
        .map(|c| c.to_string())
        .map(|c| match c.is_ascii() {
            true => c,
            false => filters::url_encode(&c, encoding),
        })
        .collect();
    format!("{path}?{query}")
}

fn inputs_for(def: &Definition, path: &SearchPath, ctx: &Context) -> Vec<(String, String)> {
    def.search
        .inputs
        .iter()
        .chain(path.inputs.iter())
        .map(|(k, v)| (k.clone(), template::render(v, ctx)))
        .collect()
}

fn request_at(url: String, path: &SearchPath, inputs: Vec<(String, String)>) -> SearchRequest {
    let response_kind = path
        .response
        .as_ref()
        .map(|r| r.kind.clone())
        .filter(|k| !k.is_empty())
        .unwrap_or_else(|| "html".to_string());
    SearchRequest {
        url,
        method: path
            .method
            .clone()
            .unwrap_or_else(|| "get".to_string())
            .to_lowercase(),
        inputs,
        response_kind,
    }
}

fn on_site_only(requests: Vec<SearchRequest>, base: &str, indexer: &str) -> Vec<SearchRequest> {
    let (kept, left): (Vec<_>, Vec<_>) = requests
        .into_iter()
        .partition(|request| on_site(&request.url, base));
    if !left.is_empty() {
        tracing::warn!(
            indexer,
            skipped = left.len(),
            "a search path leaves the indexer's own site; skipped"
        );
    }
    kept
}

#[cfg(test)]
mod tests {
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
        // query_attributes rendered `.Query.IMDBID`; categories mapped to id 42.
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
}
