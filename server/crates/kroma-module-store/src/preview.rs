//! A registry read before it is added, so whoever adds it sees what it serves
//! and whose signature its modules carry, or why it cannot be read.

use kroma_module_supervisor::{Age, Supervisor};
use serde_json::{json, Value};

use super::catalog::{self, CatalogModule, Listing, Registries};
use super::signature::Signing;

const SHOWN: usize = 10;

/// What the registry at `address` serves, and the `url` to keep it by. An
/// address that holds none is tried again as a Git repository on a host this
/// server does not know.
pub async fn preview(sup: &Supervisor, address: &str) -> Value {
    let error = match read(sup, address).await {
        Ok(listing) => return served(address, &listing.modules),
        Err(error) => error,
    };
    let Some(clone) = clone_address(address) else {
        return unread(address, &error);
    };
    match read(sup, &clone).await {
        Ok(listing) => served(&clone, &listing.modules),
        Err(_) => unread(address, &error),
    }
}

fn clone_address(address: &str) -> Option<String> {
    let clone = format!("{}.git", address.trim_end_matches('/'));
    let another = !catalog::is_repository(address) && catalog::is_repository(&clone);
    another.then_some(clone)
}

async fn read(sup: &Supervisor, address: &str) -> anyhow::Result<Listing> {
    let signing = Signing::at(address);
    catalog::fetch(Registries::new(sup, Age::Fresh), address, &signing).await
}

fn served(address: &str, modules: &[CatalogModule]) -> Value {
    let repository = catalog::repository_address(address);
    json!({
        "ok": true,
        "repository": repository.is_some(),
        "url": repository.as_deref().unwrap_or(address),
        "signer": only_signer(modules),
        "unsigned": modules.iter().filter(|m| m.signature.signer().is_none()).count(),
        "moduleCount": modules.len(),
        "modules": modules.iter().take(SHOWN).map(sampled).collect::<Vec<_>>(),
    })
}

fn unread(address: &str, error: &anyhow::Error) -> Value {
    json!({
        "ok": false,
        "repository": catalog::is_repository(address),
        "error": format!("{error:#}"),
        "moduleCount": 0,
        "modules": [],
    })
}

fn only_signer(modules: &[CatalogModule]) -> Option<&str> {
    let first = modules.first()?.signature.signer()?;
    modules
        .iter()
        .all(|m| m.signature.signer() == Some(first))
        .then_some(first)
}

fn sampled(module: &CatalogModule) -> Value {
    json!({
        "id": module.id,
        "name": module.name,
        "translations": module.translations,
        "version": module.version,
        "library": module.library,
        "icon": module.icon,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::signature::Signature;

    fn signed_by(id: &str, key: Option<&str>) -> CatalogModule {
        CatalogModule {
            signature: key.map_or(Signature::Absent, |key| Signature::By(key.into())),
            ..catalog::test_module(id, "1.0.0")
        }
    }

    #[test]
    fn a_registry_whose_modules_share_a_key_is_shown_with_it() {
        let modules = [signed_by("a.b", Some("k")), signed_by("a.c", Some("k"))];

        let shown = served("https://github.com/acme/notes/tree/main", &modules);

        assert_eq!(shown["ok"], json!(true));
        assert_eq!(shown["signer"], json!("k"));
        assert_eq!(shown["unsigned"], json!(0));
        assert_eq!(shown["repository"], json!(true));
        assert_eq!(shown["url"], json!("https://github.com/acme/notes"));
        assert_eq!(shown["moduleCount"], json!(2));
    }

    #[test]
    fn a_registry_of_several_keys_or_of_unsigned_modules_is_shown_with_none() {
        let several = [signed_by("a.b", Some("k")), signed_by("a.c", Some("j"))];
        let partly = [signed_by("a.b", Some("k")), signed_by("a.c", None)];

        assert_eq!(only_signer(&several), None);
        assert_eq!(only_signer(&partly), None);
        assert_eq!(only_signer(&[]), None);
        assert_eq!(served("https://x", &partly)["unsigned"], json!(1));
    }

    #[test]
    fn a_page_of_an_unknown_host_is_tried_as_the_repository_it_may_be() {
        let tried = [
            "https://git.acme.example/team/notes/",
            "https://github.com/acme/notes",
            "https://acme.example",
        ]
        .map(clone_address);

        assert_eq!(
            tried,
            [
                Some("https://git.acme.example/team/notes.git".to_string()),
                None,
                None
            ]
        );
    }

    #[test]
    fn a_registry_that_cannot_be_read_serves_nothing_and_says_why() {
        let shown = unread("https://github.com/acme/notes", &anyhow::anyhow!("404"));

        assert_eq!(
            shown,
            json!({
                "ok": false, "repository": true, "error": "404",
                "moduleCount": 0, "modules": [],
            })
        );
    }

    #[test]
    fn no_more_than_the_first_modules_are_shown() {
        let modules: Vec<_> = (0..12)
            .map(|n| signed_by(&format!("a.m{n}"), None))
            .collect();

        let shown = served("https://x", &modules);

        assert_eq!(shown["modules"].as_array().map(Vec::len), Some(SHOWN));
        assert_eq!(shown["moduleCount"], json!(12));
    }
}
