//! An author's Ed25519 signature over a registry artifact, and the key an
//! installed module is pinned to once a signed version of it is installed.

use anyhow::{anyhow, bail, Result};
use base64::Engine as _;
use ring::signature::{UnparsedPublicKey, ED25519};

use super::catalog::{self, ArtifactSignature, CatalogModule};

const CONTEXT: &str = "kroma-module-signature/1";
const KEY_PREFIX: &str = "ed25519-";

/// The `ed25519-` key that signed `entry`'s artifact, whose bundle has the hex
/// digest `sha256`, or `None` when it is unsigned. Refused when the signature
/// cannot be read or does not verify, and when `pinned` names another key.
pub(super) fn accepted_signer(
    entry: &CatalogModule,
    sha256: &str,
    pinned: Option<&str>,
) -> Result<Option<String>> {
    let signer = match catalog::pick_artifact(entry).and_then(|a| a.signature.as_ref()) {
        Some(signature) => Some(verified(entry, sha256, signature)?),
        None => None,
    };
    held_to_pin(entry, pinned, signer.as_deref())?;
    Ok(signer)
}

fn verified(entry: &CatalogModule, sha256: &str, signature: &ArtifactSignature) -> Result<String> {
    let (id, version) = (&entry.id, &entry.version);
    let (key, value) = decoded(signature).ok_or_else(|| {
        anyhow!("'{id}' {version} carries a signature this server cannot read; refusing to install")
    })?;
    UnparsedPublicKey::new(&ED25519, key)
        .verify(signed_message(id, version, sha256).as_bytes(), &value)
        .map_err(|_| {
            anyhow!(
                "'{id}' {version} carries a signature that does not match its bundle; refusing to install"
            )
        })?;
    Ok(signature.public_key.clone())
}

fn decoded(signature: &ArtifactSignature) -> Option<(Vec<u8>, Vec<u8>)> {
    let base64 = base64::engine::general_purpose::STANDARD;
    let key = base64
        .decode(signature.public_key.strip_prefix(KEY_PREFIX)?)
        .ok()?;
    let value = base64.decode(&signature.value).ok()?;
    (key.len() == 32 && value.len() == 64).then_some((key, value))
}

fn signed_message(id: &str, version: &str, sha256: &str) -> String {
    format!(
        "{CONTEXT}\n{id}\n{version}\n{}",
        sha256.to_ascii_lowercase()
    )
}

fn held_to_pin(entry: &CatalogModule, pinned: Option<&str>, signer: Option<&str>) -> Result<()> {
    let Some(pinned) = pinned else {
        return Ok(());
    };
    let (id, version) = (&entry.id, &entry.version);
    match signer {
        Some(key) if key == pinned => Ok(()),
        Some(key) => bail!(
            "'{id}' is pinned to the key that signed it ({pinned}), but {version} is signed by another key ({key}); remove the module and install it again to accept the new key"
        ),
        None => bail!(
            "'{id}' is pinned to the key that signed it ({pinned}), but {version} is unsigned; remove the module and install it again to accept it unsigned"
        ),
    }
}

#[cfg(test)]
mod tests {
    use base64::engine::general_purpose::STANDARD;
    use ring::rand::SystemRandom;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    use super::*;
    use crate::api::admin::store::catalog::Artifact;

    const ID: &str = "com.example.demo";

    fn sha256() -> String {
        "ab".repeat(32)
    }

    struct Author(Ed25519KeyPair);

    impl Author {
        fn new() -> Self {
            let pkcs8 = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new()).unwrap();
            Author(Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap())
        }

        fn key(&self) -> String {
            format!("ed25519-{}", STANDARD.encode(self.0.public_key().as_ref()))
        }

        fn signing(&self, version: &str, sha256: &str) -> ArtifactSignature {
            let message = format!("kroma-module-signature/1\n{ID}\n{version}\n{sha256}");
            ArtifactSignature {
                public_key: self.key(),
                value: STANDARD.encode(self.0.sign(message.as_bytes()).as_ref()),
            }
        }
    }

    fn offered(version: &str, signature: Option<ArtifactSignature>) -> CatalogModule {
        CatalogModule {
            artifacts: vec![Artifact {
                target: None,
                url: "https://x/demo.kmod".into(),
                size: None,
                sha256: Some(sha256()),
                signature,
            }],
            ..catalog::test_module(ID, version)
        }
    }

    #[test]
    fn a_signature_by_the_authors_key_names_that_key_as_the_signer() {
        let author = Author::new();
        let entry = offered("1.0.0", Some(author.signing("1.0.0", &sha256())));

        let signer = accepted_signer(&entry, &sha256(), None).unwrap();

        assert_eq!(signer, Some(author.key()));
    }

    #[test]
    fn the_checksum_is_signed_in_lowercase_whatever_case_the_registry_wrote() {
        let author = Author::new();
        let entry = offered("1.0.0", Some(author.signing("1.0.0", &sha256())));

        let signer = accepted_signer(&entry, &sha256().to_uppercase(), None).unwrap();

        assert_eq!(signer, Some(author.key()));
    }

    #[test]
    fn a_signature_over_another_bundle_is_refused() {
        let author = Author::new();
        let entry = offered("1.0.0", Some(author.signing("1.0.0", &"cd".repeat(32))));

        let refused = accepted_signer(&entry, &sha256(), None).unwrap_err();

        assert!(
            refused.to_string().contains("does not match its bundle"),
            "{refused}"
        );
    }

    #[test]
    fn a_signature_made_for_another_version_is_refused() {
        let author = Author::new();
        let entry = offered("1.0.1", Some(author.signing("1.0.0", &sha256())));

        let refused = accepted_signer(&entry, &sha256(), None);

        assert!(refused.is_err());
    }

    #[test]
    fn a_signature_that_cannot_be_read_is_refused_rather_than_read_as_unsigned() {
        let unreadable = ArtifactSignature {
            public_key: "ed25519-not base64".into(),
            value: String::new(),
        };
        let entry = offered("1.0.0", Some(unreadable));

        let refused = accepted_signer(&entry, &sha256(), None).unwrap_err();

        assert!(refused.to_string().contains("cannot read"), "{refused}");
    }

    #[test]
    fn an_unsigned_version_of_a_pinned_module_is_refused() {
        let author = Author::new();
        let entry = offered("1.1.0", None);

        let refused = accepted_signer(&entry, &sha256(), Some(&author.key())).unwrap_err();

        let refused = refused.to_string();
        assert!(refused.contains(ID), "{refused}");
        assert!(refused.contains("1.1.0 is unsigned"), "{refused}");
    }

    #[test]
    fn a_version_signed_by_another_key_is_refused() {
        let (author, stranger) = (Author::new(), Author::new());
        let entry = offered("1.1.0", Some(stranger.signing("1.1.0", &sha256())));

        let refused = accepted_signer(&entry, &sha256(), Some(&author.key())).unwrap_err();

        assert!(refused.to_string().contains("another key"), "{refused}");
    }

    #[test]
    fn a_pinned_module_takes_a_version_its_key_signed() {
        let author = Author::new();
        let entry = offered("1.1.0", Some(author.signing("1.1.0", &sha256())));

        let signer = accepted_signer(&entry, &sha256(), Some(&author.key())).unwrap();

        assert_eq!(signer, Some(author.key()));
    }

    #[test]
    fn an_unpinned_module_takes_an_unsigned_version() {
        let entry = offered("1.1.0", None);

        let signer = accepted_signer(&entry, &sha256(), None).unwrap();

        assert_eq!(signer, None);
    }
}
