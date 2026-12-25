use crate::definition::{Download, Login};
use crate::template;

use super::{Session, USER_AGENT};

type Headers = Vec<(String, String)>;

impl Session {
    // They can carry the account's key, so they go to the indexer's own site only.
    pub(super) fn site_headers(&self) -> Headers {
        let mut headers = vec![("User-Agent".to_string(), USER_AGENT.to_string())];
        if let Some(cookie) = self.state.lock().unwrap().cookie_header.clone() {
            headers.push(("Cookie".to_string(), cookie));
        }
        for (name, value) in self.declared_headers() {
            declare(&mut headers, name, value);
        }
        headers
    }

    fn declared_headers(&self) -> Headers {
        let ctx = self.ctx();
        let login = self
            .def
            .login
            .iter()
            .flat_map(|Login { headers, .. }| headers);
        let download = self
            .def
            .download
            .iter()
            .flat_map(|Download { headers, .. }| headers);
        login
            .chain(&self.def.search.headers)
            .chain(download)
            .map(|(name, value)| {
                (
                    name.clone(),
                    template::render(value, &ctx).trim().to_string(),
                )
            })
            .filter(|(_, value)| !value.is_empty())
            .collect()
    }
}

fn declare(headers: &mut Headers, name: String, value: String) {
    let known = headers
        .iter_mut()
        .find(|(known, _)| known.eq_ignore_ascii_case(&name));
    match known {
        Some((_, sent)) if name.eq_ignore_ascii_case("cookie") => {
            *sent = format!("{sent}; {value}")
        }
        Some((_, sent)) => *sent = value,
        None => headers.push((name, value)),
    }
}
