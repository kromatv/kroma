use anyhow::{bail, Result};

use crate::context::Context;
use crate::definition::{Login, LoginTest};
use crate::selector;
use crate::{engine, template};

use form::filled_form;

use super::Session;

mod form;

impl Session {
    /// No-op for public trackers. Verifies via the login `test` selector and
    /// re-logs-in when needed.
    pub fn ensure_login(&self) -> Result<()> {
        let Some(login) = &self.def.login else {
            return Ok(());
        };
        if !self.is_logged_in(login)? {
            self.perform_login(login)?;
            if let Some(test) = &login.test {
                self.confirm_login(test)?;
            }
        }
        self.state.lock().unwrap().logged_in = true;
        Ok(())
    }

    // Without a `test` block there is no cheap way to confirm the session, so
    // a login already done in this process is trusted rather than repeated on
    // every search: trackers count requests.
    fn is_logged_in(&self, login: &Login) -> Result<bool> {
        match &login.test {
            Some(test) => self.passes(test),
            None => Ok(self.state.lock().unwrap().logged_in),
        }
    }

    fn confirm_login(&self, test: &LoginTest) -> Result<()> {
        if !self.passes(test)? {
            bail!("login appeared to succeed but the test check failed");
        }
        Ok(())
    }

    fn passes(&self, test: &LoginTest) -> Result<bool> {
        let url = self.url_for(test.path.as_deref().unwrap_or_default())?;
        let page = selector::parse_document(&self.get_text(&url, &[])?);
        Ok(test
            .selector
            .as_ref()
            .is_none_or(|css| selector::select_first(page.root_element(), css).is_some()))
    }

    // The definition's `error` selectors are the only success signal for logins
    // with no `test` block.
    fn perform_login(&self, login: &Login) -> Result<()> {
        let ctx = self.ctx();
        if login.method.as_deref() == Some("cookie") {
            self.state.lock().unwrap().cookie_header = Some(pasted_cookie(login, &ctx));
            return Ok(());
        }
        refuse_login_error(login, &self.answer_to_login(login, &ctx)?)
    }

    fn answer_to_login(&self, login: &Login, ctx: &Context) -> Result<String> {
        let path = login.path.as_deref().unwrap_or_default();
        let inputs = rendered_inputs(login, ctx);
        match login.method.as_deref() {
            Some("get") => self.get_text(&self.url_for(path)?, &inputs),
            Some("post" | "getpost") => {
                let submitted_to = login.submitpath.as_deref().unwrap_or(path);
                self.post_form_text(&self.url_for(submitted_to)?, &inputs)
            }
            _ => self.submit_form(login, ctx),
        }
    }

    fn submit_form(&self, login: &Login, ctx: &Context) -> Result<String> {
        let page_url = self.url_for(login.path.as_deref().unwrap_or_default())?;
        let form = filled_form(&self.get_text(&page_url, &[])?, login, ctx);
        let submitted_to = match form.action {
            Some(action) => self.own_site_action(&action)?,
            None => page_url,
        };
        self.post_form_text(&submitted_to, &form.fields)
    }

    fn own_site_action(&self, action: &str) -> Result<String> {
        let base = self.rendered_base();
        let url = engine::join_url(&base, action);
        if !engine::on_site(&url, &base) {
            bail!("the login form sends the account to {url}, off the indexer's own site");
        }
        Ok(url)
    }
}

fn pasted_cookie(login: &Login, ctx: &Context) -> String {
    login
        .inputs
        .get("cookie")
        .map(|input| &**input)
        .or(login.cookies.first().map(String::as_str))
        .map(|cookie| template::render(cookie, ctx))
        .unwrap_or_default()
}

fn rendered_inputs(login: &Login, ctx: &Context) -> Vec<(String, String)> {
    login
        .inputs
        .iter()
        .map(|(name, input)| (name.clone(), template::render(input, ctx)))
        .collect()
}

fn refuse_login_error(login: &Login, answer: &str) -> Result<()> {
    let page = selector::parse_document(answer);
    let refusal = login.error.iter().find_map(|error| {
        let el = selector::select_first(page.root_element(), error.selector.as_ref()?)?;
        let message = error.message.as_ref().and_then(|m| m.text.clone());
        Some(message.unwrap_or_else(|| selector::element_text(el)))
    });
    match refusal {
        Some(message) => bail!("login failed: {}", message.trim()),
        None => Ok(()),
    }
}
