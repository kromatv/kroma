//! Element selection + text/attribute extraction over parsed HTML.
//!
//! Definitions target the DOM the way jQuery/AngleSharp do, which is a superset
//! of the CSS that [`scraper`] parses: `:contains("text")` picks an element by
//! the text in it, and can stand anywhere in a selector.
//!
//! XPath selectors (a minority of definitions) are handled by the optional
//! [`crate::xpath`] module; without the `xpath` feature they select nothing and
//! the engine reports the definition as unsupported.

use std::collections::HashSet;
use std::iter;

use scraper::{ElementRef, Html};

use pseudo::Pattern;

mod pseudo;

/// Is this selector string XPath (rather than CSS)? Cardigann uses a leading
/// slash / `./` / `//` to signal XPath.
pub fn is_xpath(sel: &str) -> bool {
    let s = sel.trim_start();
    s.starts_with('/') || s.starts_with("./") || s.starts_with("(/")
}

/// Select all elements matching `sel` within `scope` (descendants only).
pub fn select_all<'a>(scope: ElementRef<'a>, sel: &str) -> Vec<ElementRef<'a>> {
    let Some(pattern) = Pattern::parse(sel) else {
        return Vec::new();
    };
    below(scope).filter(|el| pattern.matches(*el)).collect()
}

/// `el` when `sel` names it, else the first element it names below. One that
/// starts with `:root` is looked for in the whole page.
pub fn find<'a>(el: ElementRef<'a>, sel: &str) -> Option<ElementRef<'a>> {
    if sel.starts_with(":root") {
        let root = el.tree().root().children().find_map(ElementRef::wrap)?;
        return select_first(root, sel);
    }
    let pattern = Pattern::parse(sel)?;
    iter::once(el)
        .chain(below(el))
        .find(|el| pattern.matches(*el))
}

fn below(scope: ElementRef) -> impl Iterator<Item = ElementRef> {
    scope.descendent_elements().filter(move |el| *el != scope)
}

/// First element matching `sel` within `scope`.
pub fn select_first<'a>(scope: ElementRef<'a>, sel: &str) -> Option<ElementRef<'a>> {
    let pattern = Pattern::parse(sel)?;
    below(scope).find(|el| pattern.matches(*el))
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
