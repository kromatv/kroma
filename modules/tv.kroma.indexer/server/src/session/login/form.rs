use scraper::ElementRef;

use crate::context::Context;
use crate::definition::Login;
use crate::selector;
use crate::template;

#[derive(Debug, Default, PartialEq)]
pub(super) struct LoginForm {
    pub(super) action: Option<String>,
    pub(super) fields: Vec<(String, String)>,
}

impl LoginForm {
    fn set(&mut self, name: &str, value: String) {
        match self.fields.iter_mut().find(|(known, _)| known == name) {
            Some(field) => field.1 = value,
            None => self.fields.push((name.to_string(), value)),
        }
    }
}

// The operator's own inputs win over what the page holds.
pub(super) fn filled_form(page: &str, login: &Login, ctx: &Context) -> LoginForm {
    let doc = selector::parse_document(page);
    let root = doc.root_element();
    let mut form = scrape_form(root, login.form.as_deref().unwrap_or("form"));
    for (name, wanted) in &login.selectorinputs {
        let found = wanted
            .selector
            .as_ref()
            .and_then(|css| selector::select_first(root, css));
        if let Some(el) = found {
            form.set(
                name,
                selector::element_value(el, wanted.attribute.as_deref()),
            );
        }
    }
    for (name, input) in &login.inputs {
        form.set(name, template::render(input, ctx));
    }
    form
}

fn scrape_form(root: ElementRef, css: &str) -> LoginForm {
    let Some(form) =
        selector::select_first(root, css).or_else(|| selector::select_first(root, "form"))
    else {
        return LoginForm::default();
    };
    LoginForm {
        action: selector::element_attr(form, "action").filter(|action| !action.is_empty()),
        fields: selector::select_all(form, "input")
            .into_iter()
            .filter_map(|input| {
                let value = selector::element_attr(input, "value").unwrap_or_default();
                Some((selector::element_attr(input, "name")?, value))
            })
            .collect(),
    }
}

#[cfg(test)]
mod tests;
