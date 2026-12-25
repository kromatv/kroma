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

// The input that holds a piece of query string rather than one value.
const RAW: &str = "$raw";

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
    let shared = (path.inheritinputs != Some(false)).then_some(&def.search.inputs);
    let sent = |value: &String| def.search.allow_empty_inputs || !value.trim().is_empty();
    shared
        .into_iter()
        .flatten()
        .chain(&path.inputs)
        .map(|(name, value)| (name, template::render(value, ctx)))
        .flat_map(|(name, value)| match name.as_str() {
            RAW => raw_inputs(&value),
            _ => Some((name.clone(), value))
                .filter(|(_, value)| sent(value))
                .into_iter()
                .collect(),
        })
        .collect()
}

fn raw_inputs(query: &str) -> Vec<(String, String)> {
    query
        .split('&')
        .map(|pair| pair.split_once('=').unwrap_or((pair, "")))
        .filter(|(name, _)| !name.is_empty())
        .map(|(name, value)| (name.to_string(), value.to_string()))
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
mod tests;
