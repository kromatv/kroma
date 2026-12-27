//! What an operator is shown of a `.kmod` they picked, before it is installed.

use base64::prelude::{Engine as _, BASE64_STANDARD};
use kroma_module_manifest::ModuleManifest;
use kroma_module_supervisor::Inspected;
use serde_json::{json, Value};

use crate::catalog::MAX_ICON_LEN;

/// The page of a bundle that was read and not installed: who made it, what it
/// is for, its picture inline, everything it declares and, against the
/// `installed` one it would replace, whether it asks for more.
pub fn shown(bundle: &Inspected, installed: Option<&ModuleManifest>) -> Value {
    let manifest = &bundle.manifest;
    json!({
        "id": manifest.id,
        "name": manifest.name,
        "version": manifest.version,
        "description": manifest.description,
        "tagline": manifest.tagline,
        "translations": manifest.translations,
        "news": manifest.news,
        "author": manifest.about.author,
        "license": manifest.about.license,
        "repository": manifest.about.repository,
        "homepage": manifest.about.homepage,
        "category": manifest.about.category,
        "icon": inline(bundle),
        "permissions": manifest.permissions,
        "storage": manifest.storage,
        "settings": manifest.settings,
        "helpers": manifest.helpers,
        "ui": manifest.ui,
        "contributes": manifest.contributes,
        "installedVersion": installed.map(|m| &m.version),
        "widensPermissions": installed.is_some_and(|installed| manifest.asks_more_than(installed)),
    })
}

fn inline(bundle: &Inspected) -> Option<String> {
    let (mime, bytes) = bundle.icon.as_ref()?;
    let icon = format!("data:{mime};base64,{}", BASE64_STANDARD.encode(bytes));
    (icon.len() <= MAX_ICON_LEN).then_some(icon)
}

#[cfg(test)]
mod tests {
    use super::{shown, Inspected, ModuleManifest, MAX_ICON_LEN};

    fn bundle(icon: Option<Vec<u8>>) -> Inspected {
        let mut manifest = ModuleManifest::new("a.b", "AB", "1.1.0");
        manifest.about.author = Some("Acme".into());
        manifest.tagline = Some("Keeps notes.".into());
        manifest.news = [("2026-12-26".into(), "Opens at once.".into())].into();
        Inspected {
            manifest,
            icon: icon.map(|bytes| ("image/png", bytes)),
        }
    }

    #[test]
    fn a_bundle_is_shown_with_its_maker_its_line_and_its_picture() {
        let page = shown(&bundle(Some(b"png".to_vec())), None);

        assert_eq!(page["author"], "Acme");
        assert_eq!(page["tagline"], "Keeps notes.");
        assert_eq!(page["news"]["2026-12-26"], "Opens at once.");
        assert_eq!(page["icon"], "data:image/png;base64,cG5n");
        assert!(page["installedVersion"].is_null());
        assert_eq!(page["widensPermissions"], false);
    }

    #[test]
    fn a_picture_too_heavy_to_send_inline_is_left_out() {
        let inline = |bytes: usize| shown(&bundle(Some(vec![0; bytes])), None)["icon"].take();
        let heaviest = (MAX_ICON_LEN - "data:image/png;base64,".len()) / 4 * 3;

        assert!(inline(heaviest).is_string());
        assert!(inline(heaviest + 3).is_null());
    }

    #[test]
    fn a_bundle_that_replaces_one_names_the_version_it_replaces() {
        let installed = ModuleManifest::new("a.b", "AB", "1.0.0");

        let page = shown(&bundle(None), Some(&installed));

        assert_eq!(page["installedVersion"], "1.0.0");
        assert!(page["icon"].is_null());
    }
}
