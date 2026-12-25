use super::XmlEl;

pub fn select_all<'a>(scope: &'a XmlEl, selector: &str) -> Vec<&'a XmlEl> {
    let steps = parse_selector(selector);
    if steps.is_empty() {
        return Vec::new();
    }
    steps.iter().fold(vec![scope], |found, step| {
        found.into_iter().flat_map(|el| step.from(el)).collect()
    })
}

pub fn select_first<'a>(scope: &'a XmlEl, selector: &str) -> Option<&'a XmlEl> {
    select_all(scope, selector).into_iter().next()
}

/// `el` when the selector names it, else the first one it names below.
pub fn find<'a>(el: &'a XmlEl, selector: &str) -> Option<&'a XmlEl> {
    let named = matches!(&parse_selector(selector)[..], [step] if step.compound.matches(el));
    named.then_some(el).or_else(|| select_first(el, selector))
}

struct Step {
    reach: Reach,
    compound: Compound,
}

enum Reach {
    Descendants,
    Children,
}

impl Step {
    fn from<'a>(&self, el: &'a XmlEl) -> Vec<&'a XmlEl> {
        let mut reached = Vec::new();
        match self.reach {
            Reach::Descendants => el.descendant_elements(&mut reached),
            Reach::Children => reached.extend(el.child_elements()),
        }
        reached.retain(|el| self.compound.matches(el));
        reached
    }
}

struct Compound {
    tag: Option<String>,
    attrs: Vec<(String, Option<String>)>,
    contains: Option<String>,
}

impl Compound {
    fn matches(&self, el: &XmlEl) -> bool {
        self.matches_tag(el) && self.matches_attrs(el) && self.matches_text(el)
    }

    fn matches_tag(&self, el: &XmlEl) -> bool {
        self.tag
            .as_ref()
            .is_none_or(|tag| el.name.eq_ignore_ascii_case(tag))
    }

    fn matches_attrs(&self, el: &XmlEl) -> bool {
        self.attrs.iter().all(|(name, wanted)| {
            el.attr(name)
                .is_some_and(|value| wanted.as_ref().is_none_or(|wanted| wanted == value))
        })
    }

    fn matches_text(&self, el: &XmlEl) -> bool {
        self.contains
            .as_ref()
            .is_none_or(|term| el.text().contains(term))
    }
}

fn parse_selector(selector: &str) -> Vec<Step> {
    let spaced = selector.replace('>', " > ");
    let mut steps = Vec::new();
    let mut reach = Reach::Descendants;
    for token in spaced.split_whitespace() {
        if token == ">" {
            reach = Reach::Children;
            continue;
        }
        steps.push(Step {
            reach: std::mem::replace(&mut reach, Reach::Descendants),
            compound: parse_compound(token),
        });
    }
    steps
}

fn parse_compound(token: &str) -> Compound {
    let (tag, mut rest) = token.split_at(token.find(['[', ':']).unwrap_or(token.len()));
    let mut attrs = Vec::new();
    while let Some((attr, after)) = rest.strip_prefix('[').and_then(|r| r.split_once(']')) {
        attrs.push(parse_attr(attr));
        rest = after;
    }
    Compound {
        tag: Some(tag)
            .filter(|tag| !matches!(*tag, "" | "*"))
            .map(str::to_string),
        attrs,
        contains: contained_term(rest),
    }
}

fn parse_attr(attr: &str) -> (String, Option<String>) {
    match attr.split_once('=') {
        Some((name, value)) => (name.trim().to_string(), Some(unquoted(value).to_string())),
        None => (attr.trim().to_string(), None),
    }
}

fn contained_term(rest: &str) -> Option<String> {
    let (argument, _) = rest.strip_prefix(":contains(")?.rsplit_once(')')?;
    let term = unquoted(argument.trim());
    (!term.is_empty()).then(|| term.to_string())
}

fn unquoted(text: &str) -> &str {
    text.trim_matches(['"', '\''])
}
