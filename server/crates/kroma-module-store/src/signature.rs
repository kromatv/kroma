//! An author's Ed25519 signature over a registry artifact: what the one in a
//! row is worth, whose a registry's modules must carry, and the key an installed
//! module is pinned to once a signed version of it is installed.

use anyhow::{bail, Result};
use base64::Engine as _;
use ring::signature::{UnparsedPublicKey, ED25519};
use serde::Serialize;
use thiserror::Error;

use super::catalog::{self, ArtifactSignature, CatalogModule};

const CONTEXT: &str = "kroma-module-signature/1";
const KEY_PREFIX: &str = "ed25519-";

/// The keys KROMA signs its own modules with: the one in use, then the spare
/// that takes over if the first is lost or stolen.
pub const KROMA_KEYS: [&str; 2] = [
    "ed25519-KKj8i90NDydYovdZDn4A1khsK8VizqZE11f5JNg4Mnk=",
    "ed25519-CiC5YX/4u5OlflZDsO+dXWj3zPMgdBR3+f7RMeKzXXc=",
];

/// Whose signature the modules of a registry must carry: nobody's, anybody's,
/// that of one `ed25519-` key, or KROMA's own.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Signing {
    #[default]
    Optional,
    Required,
    By(String),
    Kroma,
}

impl Signing {
    /// What a registry at `address` is held to when no key says more: a Git
    /// repository offers signed modules only.
    pub fn at(address: &str) -> Self {
        if catalog::is_repository(address) {
            Self::Required
        } else {
            Self::Optional
        }
    }
}

/// What the signature in a registry row is worth, known before anything is
/// downloaded: it covers the checksum the row publishes.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Signature {
    #[default]
    Absent,
    By(String),
    Broken(SignatureProblem),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Error)]
#[serde(rename_all = "camelCase")]
pub enum SignatureProblem {
    #[error("unsigned, and its registry must offer signed modules only")]
    Unsigned,
    #[error("signed in a way this server cannot read")]
    Unreadable,
    #[error("signed, but the signature does not match its bundle")]
    Mismatched,
    #[error("signed by another key than the one its registry was added with; remove the registry and add it again to accept the new key")]
    OtherKey,
    #[error("not signed by the key that signed the installed version")]
    OtherThanInstalled,
    #[error("signed by a key that is not KROMA's own")]
    #[serde(rename = "otherKey")]
    NotKroma,
}

impl Signature {
    /// The signature of the artifact this server takes of `entry`.
    pub(super) fn of(entry: &CatalogModule) -> Self {
        let Some(artifact) = catalog::pick_artifact(entry) else {
            return Self::Absent;
        };
        let Some(signature) = &artifact.signature else {
            return Self::Absent;
        };
        let Some((key, value)) = decoded(signature) else {
            return Self::Broken(SignatureProblem::Unreadable);
        };
        let sha256 = artifact.sha256.as_deref().unwrap_or_default().trim();
        let message = signed_message(&entry.id, &entry.version, sha256);
        match UnparsedPublicKey::new(&ED25519, key).verify(message.as_bytes(), &value) {
            Ok(()) => Self::By(signature.public_key.clone()),
            Err(_) => Self::Broken(SignatureProblem::Mismatched),
        }
    }

    pub fn signer(&self) -> Option<&str> {
        match self {
            Self::By(key) => Some(key),
            Self::Absent | Self::Broken(_) => None,
        }
    }
}

/// What keeps `entry` from being installed when its signature does: it is
/// broken, or not the one its registry's modules must carry.
pub(super) fn problem(entry: &CatalogModule) -> Option<SignatureProblem> {
    match (&entry.signing, &entry.signature) {
        (_, Signature::Broken(problem)) => Some(*problem),
        (Signing::Optional, _) | (Signing::Required, Signature::By(_)) => None,
        (_, Signature::Absent) => Some(SignatureProblem::Unsigned),
        (Signing::By(key), Signature::By(signer)) => {
            (!same_signer(key, signer)).then_some(SignatureProblem::OtherKey)
        }
        (Signing::Kroma, Signature::By(signer)) => {
            (!is_kroma(signer)).then_some(SignatureProblem::NotKroma)
        }
    }
}

/// Whether `entry` is signed by the key its installed version is `pinned` to,
/// or that version is pinned to none.
pub(super) fn keeps_pin(entry: &CatalogModule, pinned: Option<&str>) -> bool {
    pinned.is_none_or(|pinned| {
        entry
            .signature
            .signer()
            .is_some_and(|signer| same_signer(signer, pinned))
    })
}

fn is_kroma(key: &str) -> bool {
    KROMA_KEYS.contains(&key)
}

fn same_signer(key: &str, other: &str) -> bool {
    key == other || (is_kroma(key) && is_kroma(other))
}

/// The `ed25519-` key that signed `entry`'s artifact, or `None` when it is
/// unsigned. Refused when its signature has a [`problem`], and when `pinned`
/// names another key.
pub(super) fn accepted_signer(
    entry: &CatalogModule,
    pinned: Option<&str>,
) -> Result<Option<String>> {
    if let Some(problem) = problem(entry) {
        let (id, version) = (&entry.id, &entry.version);
        bail!("'{id}' {version} is {problem}");
    }
    let signer = entry.signature.signer();
    held_to_pin(entry, pinned, signer)?;
    Ok(signer.map(str::to_string))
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
        Some(key) if same_signer(key, pinned) => Ok(()),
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
    use crate::catalog::Artifact;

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

    fn listed(
        version: &str,
        sha256: String,
        signature: Option<ArtifactSignature>,
    ) -> CatalogModule {
        let mut entry = CatalogModule {
            artifacts: vec![Artifact {
                target: None,
                url: "https://x/demo.kmod".into(),
                size: None,
                sha256: Some(sha256),
                signature,
            }],
            ..catalog::test_module(ID, version)
        };
        entry.signature = Signature::of(&entry);
        entry
    }

    fn offered(version: &str, signature: Option<ArtifactSignature>) -> CatalogModule {
        listed(version, sha256(), signature)
    }

    fn held_to(signing: Signing, signature: Option<ArtifactSignature>) -> CatalogModule {
        CatalogModule {
            signing,
            ..offered("1.0.0", signature)
        }
    }

    #[test]
    fn a_signature_by_the_authors_key_names_that_key_as_the_signer() {
        let author = Author::new();
        let entry = offered("1.0.0", Some(author.signing("1.0.0", &sha256())));

        let signer = accepted_signer(&entry, None).unwrap();

        assert_eq!(signer, Some(author.key()));
    }

    #[test]
    fn the_checksum_is_signed_in_lowercase_whatever_case_the_registry_wrote() {
        let author = Author::new();
        let signature = author.signing("1.0.0", &sha256());
        let entry = listed("1.0.0", sha256().to_uppercase(), Some(signature));

        let signer = accepted_signer(&entry, None).unwrap();

        assert_eq!(signer, Some(author.key()));
    }

    #[test]
    fn a_signature_over_another_bundle_is_refused() {
        let author = Author::new();
        let entry = offered("1.0.0", Some(author.signing("1.0.0", &"cd".repeat(32))));

        let refused = accepted_signer(&entry, None).unwrap_err();

        assert!(
            refused.to_string().contains("does not match its bundle"),
            "{refused}"
        );
    }

    #[test]
    fn a_signature_made_for_another_version_is_refused() {
        let author = Author::new();
        let entry = offered("1.0.1", Some(author.signing("1.0.0", &sha256())));

        let refused = accepted_signer(&entry, None);

        assert!(refused.is_err());
    }

    #[test]
    fn a_signature_that_cannot_be_read_is_refused_rather_than_read_as_unsigned() {
        let author = Author::new();
        let signed = || author.signing("1.0.0", &sha256());
        let key = |public_key: &str| ArtifactSignature {
            public_key: public_key.into(),
            ..signed()
        };
        let short = ArtifactSignature {
            value: "AAAA".into(),
            ..signed()
        };

        for unreadable in [key("ed25519-not base64"), key("ed25519-AAAA"), short] {
            let entry = offered("1.0.0", Some(unreadable));

            let refused = accepted_signer(&entry, None).unwrap_err();

            assert!(refused.to_string().contains("cannot read"), "{refused}");
        }
    }

    #[test]
    fn an_unsigned_version_of_a_pinned_module_is_refused() {
        let author = Author::new();
        let entry = offered("1.1.0", None);

        let refused = accepted_signer(&entry, Some(&author.key())).unwrap_err();

        let refused = refused.to_string();
        assert!(refused.contains(ID), "{refused}");
        assert!(refused.contains("1.1.0 is unsigned"), "{refused}");
    }

    #[test]
    fn a_version_signed_by_another_key_is_refused() {
        let (author, stranger) = (Author::new(), Author::new());
        let entry = offered("1.1.0", Some(stranger.signing("1.1.0", &sha256())));

        let refused = accepted_signer(&entry, Some(&author.key())).unwrap_err();

        assert!(refused.to_string().contains("another key"), "{refused}");
    }

    #[test]
    fn a_pinned_module_takes_a_version_its_key_signed() {
        let author = Author::new();
        let entry = offered("1.1.0", Some(author.signing("1.1.0", &sha256())));

        let signer = accepted_signer(&entry, Some(&author.key())).unwrap();

        assert_eq!(signer, Some(author.key()));
    }

    #[test]
    fn an_unpinned_module_takes_an_unsigned_version() {
        let entry = offered("1.1.0", None);

        let signer = accepted_signer(&entry, None).unwrap();

        assert_eq!(signer, None);
    }

    #[test]
    fn a_registry_that_must_be_signed_offers_no_unsigned_module() {
        let entry = held_to(Signing::Required, None);

        let refused = accepted_signer(&entry, None).unwrap_err();

        assert_eq!(problem(&entry), Some(SignatureProblem::Unsigned));
        assert!(refused.to_string().contains("is unsigned"), "{refused}");
    }

    #[test]
    fn a_registry_that_must_be_signed_takes_any_author_s_key() {
        let author = Author::new();
        let entry = held_to(Signing::Required, Some(author.signing("1.0.0", &sha256())));

        assert_eq!(problem(&entry), None);
    }

    #[test]
    fn a_registry_held_to_a_key_takes_what_that_key_signed_and_nothing_else() {
        let (author, stranger) = (Author::new(), Author::new());
        let rule = || Signing::By(author.key());

        let theirs = held_to(rule(), Some(author.signing("1.0.0", &sha256())));
        let foreign = held_to(rule(), Some(stranger.signing("1.0.0", &sha256())));
        let unsigned = held_to(rule(), None);

        assert_eq!(problem(&theirs), None);
        assert_eq!(problem(&foreign), Some(SignatureProblem::OtherKey));
        assert_eq!(problem(&unsigned), Some(SignatureProblem::Unsigned));
    }

    fn official(version: &str, signature: Signature) -> CatalogModule {
        CatalogModule {
            signing: Signing::Kroma,
            signature,
            ..catalog::test_module(ID, version)
        }
    }

    #[test]
    fn the_official_registry_offers_what_either_of_kroma_s_keys_signed_and_nothing_else() {
        let ours = KROMA_KEYS.map(|key| problem(&official("1.0.0", Signature::By(key.into()))));
        let stranger = official("1.0.0", Signature::By(Author::new().key()));
        let unsigned = official("1.0.0", Signature::Absent);

        let refused = accepted_signer(&stranger, None).unwrap_err();

        assert_eq!(ours, [None, None]);
        assert_eq!(problem(&unsigned), Some(SignatureProblem::Unsigned));
        assert!(refused.to_string().contains("not KROMA's"), "{refused}");
    }

    #[test]
    fn a_module_pinned_to_one_of_kroma_s_keys_follows_kroma_to_the_other() {
        let [in_use, spare] = KROMA_KEYS;
        let moved = official("1.1.0", Signature::By(spare.into()));
        let stranger = Author::new().key();

        assert!(keeps_pin(&moved, Some(in_use)));
        assert!(!keeps_pin(&moved, Some(&stranger)));

        let signer = accepted_signer(&moved, Some(in_use)).unwrap();
        let refused = accepted_signer(&moved, Some(&stranger));

        assert_eq!(signer.as_deref(), Some(spare));
        assert!(refused.is_err());
    }

    #[test]
    fn a_repository_added_with_kroma_s_key_follows_it_to_the_other_too() {
        let [in_use, spare] = KROMA_KEYS;
        let entry = CatalogModule {
            signing: Signing::By(in_use.into()),
            ..official("1.0.0", Signature::By(spare.into()))
        };

        assert_eq!(problem(&entry), None);
    }

    #[test]
    fn kroma_s_keys_are_keys_a_signature_can_be_checked_with() {
        let lengths = KROMA_KEYS.map(|key| {
            let raw = STANDARD.decode(key.strip_prefix(KEY_PREFIX).unwrap());
            raw.unwrap().len()
        });

        assert_eq!(lengths, [32, 32]);
    }

    #[test]
    fn a_client_reads_a_stranger_s_key_the_same_way_in_every_registry() {
        let problems = [SignatureProblem::OtherKey, SignatureProblem::NotKroma];

        let read = problems.map(|problem| serde_json::to_value(problem).unwrap());

        assert_eq!(read, ["otherKey", "otherKey"]);
    }

    #[test]
    fn a_module_with_nothing_to_install_carries_no_signature() {
        let entry = catalog::test_module(ID, "1.0.0");

        assert_eq!(Signature::of(&entry), Signature::Absent);
    }
}
