//! Element selection + text/attribute extraction over parsed HTML.
//!
//! Definitions target the DOM the way jQuery/AngleSharp do, which is a superset
//! of what the pure-CSS [`scraper`] engine parses. The two extensions that
//! actually appear in real definitions are handled here:
//!
//! - `:contains("text")` - not standard CSS; emulated by stripping it from the
//!   selector and post-filtering matched elements by their text content.
//! - `:has(sub)` - supported natively by recent `selectors`; left in the
//!   selector and only stripped if parsing fails.
//!
//! XPath selectors (a minority of definitions) are handled by the optional
//! [`crate::xpath`] module; without the `xpath` feature they select nothing and
//! the engine reports the definition as unsupported.

use std::collections::HashSet;

use scraper::{ElementRef, Html, Selector};

use pseudo::{strip_contains, strip_has};

mod pseudo;

/// Is this selector string XPath (rather than CSS)? Cardigann uses a leading
/// slash / `./` / `//` to signal XPath.
pub fn is_xpath(sel: &str) -> bool {
    let s = sel.trim_start();
    s.starts_with('/') || s.starts_with("./") || s.starts_with("(/")
}

/// Select all elements matching `sel` within `scope` (descendants only), with
/// `:contains()` emulation.
pub fn select_all<'a>(scope: ElementRef<'a>, sel: &str) -> Vec<ElementRef<'a>> {
    let (clean, terms) = strip_contains(sel);
    // A selector that is ONLY `:contains("x")` strips to empty, which fails to
    // parse and would silently match nothing - breaking Cardigann's login-error
    // / freeleech checks. In jQuery a bare `:contains` matches ANY element
    // holding the text, so fall back to the universal selector instead.
    let css = match clean.trim() {
        "" if !terms.is_empty() => "*",
        css => css,
    };
    let Some(parsed) = parse_css(css) else {
        return Vec::new();
    };
    let holds_every_term = |el: &ElementRef| {
        terms
            .iter()
            .all(|term| element_text(*el).contains(term.as_str()))
    };
    scope.select(&parsed).filter(holds_every_term).collect()
}

fn parse_css(css: &str) -> Option<Selector> {
    Selector::parse(css)
        .or_else(|_| Selector::parse(strip_has(css).trim()))
        .ok()
}

/// First element matching `sel` within `scope`.
pub fn select_first<'a>(scope: ElementRef<'a>, sel: &str) -> Option<ElementRef<'a>> {
    select_all(scope, sel).into_iter().next()
}

/// The normalized visible text of an element: all descendant text, trimmed with
/// internal whitespace runs collapsed to single spaces (matching how trackers
/// render titles).
pub fn element_text(el: ElementRef) -> String {
    normalize_ws(&el.text().collect::<String>())
}

/// Element text with a set of descendant sub-trees removed first (Cardigann's
/// `remove:`), e.g. dropping a nested "FREELEECH" badge from a title cell.
pub fn element_text_removing(el: ElementRef, remove: &str) -> String {
    let excluded: HashSet<_> = select_all(el, remove)
        .iter()
        .flat_map(|removed| removed.descendants())
        .map(|node| node.id())
        .collect();
    let kept: String = el
        .descendants()
        .filter(|node| !excluded.contains(&node.id()))
        .filter_map(|node| node.value().as_text().map(|text| &**text))
        .collect();
    normalize_ws(&kept)
}

/// What a definition reads off an element: the attribute it names, empty when
/// the element has none, or the element's text.
pub fn element_value(el: ElementRef, attr: Option<&str>) -> String {
    match attr {
        Some(attr) => element_attr(el, attr).unwrap_or_default(),
        None => element_text(el),
    }
}

/// Read an attribute off an element (normalized whitespace).
pub fn element_attr(el: ElementRef, attr: &str) -> Option<String> {
    el.value().attr(attr).map(|v| v.trim().to_string())
}

pub(crate) fn normalize_ws(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn parse_document(body: &str) -> Html {
    Html::parse_document(body)
}

#[cfg(test)]
mod tests;
