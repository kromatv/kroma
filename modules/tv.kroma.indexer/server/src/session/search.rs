use std::collections::HashSet;

use crate::engine::{self, SearchRequest};
use crate::{Query, Release, SearchOutcome};

use super::response::{browser_json, declared_empty, refusal, snippet};
use super::{Session, RATE_LIMIT_COOLDOWN};

struct Answer {
    bytes: usize,
    body: String,
}

impl Session {
    /// Run `query` against this indexer: log in if needed, fetch each search
    /// path, and parse the responses into releases.
    pub fn search(&self, query: &Query, wanted_cats: &[u32]) -> SearchOutcome {
        let mut outcome = SearchOutcome::default();
        if let Err(e) = self.ensure_login() {
            tracing::warn!(indexer = %self.def.name, error = %format!("{e:#}"), "login failed");
            outcome
                .errors
                .push(format!("{}: login: {e:#}", self.def.name));
            return outcome;
        }
        let mut seen = HashSet::new();
        for req in self.requests_for(query, wanted_cats) {
            self.search_one(&req, &mut seen, &mut outcome);
        }
        tracing::info!(
            indexer = %self.def.name,
            releases = outcome.releases.len(),
            errors = outcome.errors.len(),
            "search done",
        );
        outcome
    }

    fn requests_for(&self, query: &Query, wanted_cats: &[u32]) -> Vec<SearchRequest> {
        let requests = engine::build_requests(&self.def, &self.cfg, query, wanted_cats);
        tracing::info!(
            indexer = %self.def.name,
            keywords = %query.keywords(),
            wanted_categories = ?wanted_cats,
            paths = requests.len(),
            "searching",
        );
        if requests.is_empty() {
            tracing::warn!(
                indexer = %self.def.name,
                wanted_categories = ?wanted_cats,
                "definition produced no search path for this query; nothing was asked",
            );
        }
        requests
    }

    fn search_one(
        &self,
        req: &SearchRequest,
        seen: &mut HashSet<String>,
        outcome: &mut SearchOutcome,
    ) {
        match self.releases_at(req) {
            Ok(releases) => outcome.releases.extend(
                releases
                    .into_iter()
                    .filter(|release| seen.insert(release.guid.clone())),
            ),
            Err(message) => outcome.errors.push(format!("{}: {message}", self.def.name)),
        }
    }

    fn releases_at(&self, req: &SearchRequest) -> Result<Vec<Release>, String> {
        let answer = self.answer_to(req)?;
        if let Some(message) = refusal(&req.response_kind, &answer.body) {
            self.note_refusal(req, answer.bytes, &message);
            return Err(message);
        }
        let releases = self.parsed(req, &answer)?;
        if releases.is_empty() {
            self.note_no_row(req, &answer);
        } else {
            tracing::info!(
                indexer = %self.def.name,
                url = %req.url,
                bytes = answer.bytes,
                kind = %req.response_kind,
                parsed = releases.len(),
                "response parsed",
            );
        }
        Ok(releases)
    }

    fn answer_to(&self, req: &SearchRequest) -> Result<Answer, String> {
        let fetched = match req.method.as_str() {
            "post" => self.post_form_text(&req.url, &req.inputs),
            _ => self.get_text(&req.url, &req.inputs),
        };
        let raw = fetched.map_err(|e| {
            tracing::warn!(
                indexer = %self.def.name,
                url = %req.url,
                method = %req.method,
                error = %format!("{e:#}"),
                "fetch failed",
            );
            format!("{e:#}")
        })?;
        let raw = self.unwrapped(&req.response_kind, raw);
        Ok(Answer {
            bytes: raw.len(),
            body: engine::preprocess(&self.def, &self.cfg, &raw),
        })
    }

    fn parsed(&self, req: &SearchRequest, answer: &Answer) -> Result<Vec<Release>, String> {
        let parse = match req.response_kind.as_str() {
            "json" => engine::parse_json,
            "xml" => engine::parse_xml,
            _ => engine::parse_html_auto,
        };
        parse(&self.def, &self.cfg, &answer.body).map_err(|e| {
            tracing::warn!(
                indexer = %self.def.name,
                url = %req.url,
                bytes = answer.bytes,
                kind = %req.response_kind,
                error = %format!("{e:#}"),
                "parse failed",
            );
            format!("parse: {e:#}")
        })
    }

    fn unwrapped(&self, kind: &str, body: String) -> String {
        if kind != "json" || self.flaresolverr.is_none() {
            return body;
        }
        browser_json(&body).unwrap_or(body)
    }

    // A tracker that refuses the query answers 200 with an error document, which
    // parses to zero rows: that is the indexer failing, not an empty result.
    fn note_refusal(&self, req: &SearchRequest, bytes: usize, message: &str) {
        tracing::warn!(
            indexer = %self.def.name,
            url = %req.url,
            bytes,
            error = %message,
            "the tracker returned an error document",
        );
        if message.contains("429") {
            // Rate limited: stop asking for a while, rather than spending the
            // next search's budget re-earning the same refusal.
            self.hold_off(RATE_LIMIT_COOLDOWN);
        } else {
            // Anything else it refuses may be the session, so the next search
            // logs in again rather than reusing a dead one.
            self.invalidate_login();
        }
    }

    // The tracker answered with no rows: either it genuinely has nothing, or the
    // definition's row selector no longer matches its markup. Only the body
    // tells the two apart, so a short one is quoted.
    fn note_no_row(&self, req: &SearchRequest, answer: &Answer) {
        // A newznab `total="0"` response header is the tracker stating it has
        // nothing, so warning about selectors there cries wolf.
        if declared_empty(&answer.body) {
            tracing::info!(
                indexer = %self.def.name,
                url = %req.url,
                bytes = answer.bytes,
                "the tracker has nothing for this query",
            );
            return;
        }
        tracing::warn!(
            indexer = %self.def.name,
            url = %req.url,
            bytes = answer.bytes,
            kind = %req.response_kind,
            body = %snippet(&answer.body),
            "answered, but no row matched the definition's selectors",
        );
    }
}
