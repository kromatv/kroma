use scraper::{ElementRef, Selector};

use super::element_text;
use syntax::{split, split_group, text_of};

mod syntax;

const COMBINATORS: [char; 6] = ['>', '+', '~', ' ', '\t', '\n'];

/// A selector as definitions write it: CSS, with what jQuery reads and the CSS
/// engine refuses, `:contains("text")` and a `:has()` inside another.
pub(super) struct Pattern(Vec<Vec<Step>>);

struct Step {
    reach: Reach,
    css: Selector,
    tests: Vec<Test>,
}

#[derive(Clone, Copy)]
enum Reach {
    Inside,
    Child,
    Next,
    After,
}

enum Test {
    Contains(String),
    Not(Pattern),
    Has(Pattern),
}

impl Pattern {
    pub(super) fn parse(selector: &str) -> Option<Self> {
        if let Some(whole) = Step::plain(selector) {
            return Some(Pattern(vec![vec![whole]]));
        }
        split(selector, &[','])
            .into_iter()
            .map(|(_, path)| parse_path(path))
            .collect::<Option<_>>()
            .map(Pattern)
    }

    pub(super) fn matches(&self, el: ElementRef) -> bool {
        self.leads_to(el, None)
    }

    // Whether one of its paths ends at `el`, starting from `anchor` if given.
    fn leads_to(&self, el: ElementRef, anchor: Option<ElementRef>) -> bool {
        self.0.iter().any(|path| ends_at(path, el, anchor))
    }
}

fn parse_path(path: &str) -> Option<Vec<Step>> {
    let mut reach = Reach::Inside;
    let mut steps = Vec::new();
    for (combinator, compound) in split(path, &COMBINATORS) {
        reach = match combinator {
            Some('>') => Reach::Child,
            Some('+') => Reach::Next,
            Some('~') => Reach::After,
            _ => reach,
        };
        if !compound.is_empty() {
            steps.push(Step::parse(reach, compound)?);
            reach = Reach::Inside;
        }
    }
    (!steps.is_empty()).then_some(steps)
}

fn ends_at(path: &[Step], el: ElementRef, anchor: Option<ElementRef>) -> bool {
    let Some((last, before)) = path.split_last() else {
        return anchor.is_none_or(|anchor| anchor == el);
    };
    if before.is_empty() && anchor.is_none() {
        return last.matches(el);
    }
    last.matches(el)
        && last
            .reach
            .origins(el)
            .into_iter()
            .any(|origin| ends_at(before, origin, anchor))
}

impl Reach {
    fn origins(self, el: ElementRef) -> Vec<ElementRef> {
        match self {
            Reach::Inside => el.ancestors().filter_map(ElementRef::wrap).collect(),
            Reach::Child => el.parent().and_then(ElementRef::wrap).into_iter().collect(),
            Reach::Next => el
                .prev_siblings()
                .filter_map(ElementRef::wrap)
                .take(1)
                .collect(),
            Reach::After => el.prev_siblings().filter_map(ElementRef::wrap).collect(),
        }
    }
}

impl Step {
    fn plain(css: &str) -> Option<Self> {
        Some(Step {
            reach: Reach::Inside,
            css: Selector::parse(css).ok()?,
            tests: Vec::new(),
        })
    }

    fn parse(reach: Reach, compound: &str) -> Option<Self> {
        let mut css = String::new();
        let mut tests = Vec::new();
        let mut rest = compound;
        while let Some((before, argument, after)) = split_group(rest) {
            let (kept, name) = before.rsplit_once(':')?;
            if let Some(test) = Test::parse(name, argument) {
                css.push_str(kept);
                tests.push(test);
            } else {
                css.push_str(&rest[..rest.len() - after.len()]);
            }
            rest = after;
        }
        css.push_str(rest);
        let plain = Step::plain(if css.is_empty() { "*" } else { &css })?;
        Some(Step {
            reach,
            tests,
            ..plain
        })
    }

    fn matches(&self, el: ElementRef) -> bool {
        self.css.matches(&el) && self.tests.iter().all(|test| test.passes(el))
    }
}

impl Test {
    // `None` is a pseudo-class left for the CSS engine to read.
    fn parse(name: &str, argument: &str) -> Option<Self> {
        if Selector::parse(&format!(":{name}({argument})")).is_ok() {
            return None;
        }
        match name {
            "contains" => Some(Test::Contains(text_of(argument))),
            "not" => Pattern::parse(argument).map(Test::Not),
            "has" => Pattern::parse(argument).map(Test::Has),
            _ => None,
        }
    }

    fn passes(&self, el: ElementRef) -> bool {
        match self {
            Test::Contains(text) => element_text(el).contains(text),
            Test::Not(pattern) => !pattern.matches(el),
            Test::Has(pattern) => el
                .descendent_elements()
                .any(|below| below != el && pattern.leads_to(below, Some(el))),
        }
    }
}
