//! Where an installed module came from, recorded beside it at install time so
//! the admin can tell an artifact apart from a locally built component.

use std::path::Path;
use std::sync::PoisonError;

use kroma_module_manifest::Declared;
use sha2::Digest;

use super::{Supervisor, MODULE_COMPONENT};

/// Written beside a module at install time; not part of the `.kmod` itself.
pub(crate) const ORIGIN_FILE: &str = "origin.json";

/// Where an installed module came from.
#[derive(Debug, Clone, Default, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Origin {
    /// `registry` | `upload` | `url` | `unknown`.
    pub kind: String,
    /// The catalog or artifact URL, when it came from one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    /// Unix seconds.
    pub installed_at: i64,
    /// The component's size and mtime AS INSTALLED. Compared against what is on
    /// disk to spot a local build; recorded rather than inferred from
    /// `installed_at` so restoring a backup (which rewrites mtimes wholesale)
    /// does not read as one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bin: Option<BinStamp>,
    /// The component on disk is not the one installed: a dev loop swapped it, so
    /// this module is NOT running the artifact it was installed from.
    #[serde(default)]
    pub local_build: bool,
    /// Came from the official catalog. Recorded here at install time because
    /// `url` is the artifact's address, which names a release host rather than
    /// the catalog that listed it. Absent in a record written before this
    /// existed, which reads as "not known to be official".
    #[serde(default)]
    pub official: bool,
    /// The address of the catalog that listed it, when it came from one. Absent
    /// in a record written before this existed, which names no catalog.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub registry: Option<String>,
    /// The sha256 of the component the host installed, which it must match to
    /// start.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub component_sha256: Option<String>,
    /// The `ed25519-<base64>` key that signed the version installed from a
    /// registry. Every later registry install of this id must be signed by it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signer: Option<String>,
    /// Uploaded by `kroma dev`: its component is compiled for a short wait
    /// after a save rather than to run fast. Any other install compiles it
    /// again.
    #[serde(default)]
    pub dev: bool,
    /// Kept at this version: no update nobody is looking at replaces it.
    #[serde(default)]
    pub held: bool,
}

/// Where a module being installed came from, as the caller knows it.
#[derive(Debug, Clone, Copy, Default)]
pub struct Source<'a> {
    /// `registry` | `upload` | `url`.
    pub kind: &'a str,
    /// The artifact's address, when there was one.
    pub url: Option<&'a str>,
    /// The catalog that listed it was the official one.
    pub official: bool,
    /// The address of the catalog that listed it.
    pub registry: Option<&'a str>,
    /// The `ed25519-<base64>` key whose signature over the artifact was
    /// verified, recorded as the module's pin.
    pub signer: Option<&'a str>,
    /// What the bundle may declare, for this install to go through.
    pub accept: Accept<'a>,
    /// Uploaded by `kroma dev`, recorded as [`Origin::dev`].
    pub dev: bool,
    /// Kept at this version, recorded as [`Origin::held`].
    pub held: bool,
    /// The operator agreed that this version, an earlier one, puts the module's
    /// database back to what it can read. Refused with [`DataTooNew`] otherwise.
    pub rewinds_data: bool,
}

impl<'a> Source<'a> {
    /// A bundle a catalog listed at `url`, held to what `accept` lets through.
    pub fn registry(url: &'a str, official: bool, accept: Accept<'a>) -> Self {
        Self {
            kind: "registry",
            url: Some(url),
            official,
            accept,
            ..Self::default()
        }
    }

    /// A bundle an operator handed over themselves, from `url` or as an upload
    /// when there is none, accepted as it declares itself.
    pub fn by_hand(url: Option<&'a str>) -> Self {
        Self {
            kind: if url.is_some() { "url" } else { "upload" },
            url,
            ..Self::default()
        }
    }
}

/// What an operator accepted, which a bundle's declaration is held to.
#[derive(Debug, Clone, Copy, Default)]
pub enum Accept<'a> {
    /// They read the bundle's own declaration, or it comes from no catalog.
    #[default]
    Anything,
    /// They read this declaration on its catalog row, so the bundle must say the
    /// same: its `permissions`, the core tables of its `storage`, its `settings`,
    /// its `helpers` and the points it answers. A part the row leaves out admits
    /// only a bundle that leaves it out or leaves it empty.
    Exactly(Declared<'a>),
    /// Nobody is looking, so the bundle may ask for no more than what is
    /// installed: no wider `permissions`, no core table to reach or adopt, no
    /// setting or point the installed version did not declare, and the same
    /// declaration as its catalog row when it has one. A module that is not
    /// installed yet asks for everything it declares. Refused with
    /// [`AsksForMore`].
    NoWider(Option<Declared<'a>>),
}

/// An install nobody is looking at, refused because the bundle asks for more
/// than the installed version was granted. Only the install plan takes it.
#[derive(Debug)]
pub struct AsksForMore {
    pub id: String,
}

impl std::fmt::Display for AsksForMore {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "'{}' asks for more than the installed version; accept it from the install plan",
            self.id
        )
    }
}

impl std::error::Error for AsksForMore {}

/// An earlier version refused because a later one upgraded the module's database
/// past what it reads. Nothing changed: the later version still runs.
#[derive(Debug)]
pub struct DataTooNew {
    pub id: String,
    /// When the copy this version would go back to was made, in Unix seconds.
    /// `None` when none was kept, so it would start with an empty database.
    pub copied_at: Option<i64>,
}

impl std::fmt::Display for DataTooNew {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "a later version upgraded '{}'s database, and this one cannot read it",
            self.id
        )
    }
}

impl std::error::Error for DataTooNew {}

/// Identity of an installed component, enough to notice it was replaced.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinStamp {
    pub size: u64,
    /// Unix seconds.
    pub mtime: i64,
}

impl Origin {
    pub(crate) fn unknown() -> Self {
        Self {
            kind: "unknown".into(),
            ..Self::default()
        }
    }
}

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(sha2::Sha256::digest(bytes))
}

pub(crate) fn stamp_of(path: &Path) -> Option<BinStamp> {
    let meta = std::fs::metadata(path).ok()?;
    Some(BinStamp {
        size: meta.len(),
        mtime: kroma_primitives::changed_secs(&meta),
    })
}

impl Supervisor {
    /// Where an installed module came from, and whether its component has been
    /// swapped since. Read from the `origin.json` written at install time;
    /// modules installed before that existed report `Origin::unknown()`.
    pub fn origin(&self, id: &str) -> Origin {
        let dir = self.installed_dir(id);
        let mut origin = read_origin(&dir).unwrap_or_else(Origin::unknown);
        // A component that is not the one recorded at install is one a dev loop
        // swapped in, so the module is not running the artifact it was installed
        // from.
        if let (Some(installed), Some(current)) =
            (origin.bin.clone(), stamp_of(&dir.join(MODULE_COMPONENT)))
        {
            origin.local_build = current != installed;
        }
        origin
    }

    /// `id`'s component in `dir`, as long as it is the one the host put there:
    /// its sha256 must be the one recorded beside it.
    pub(crate) fn verified_component(
        &self,
        dir: &Path,
        id: &str,
    ) -> anyhow::Result<(Vec<u8>, String)> {
        let wasm = std::fs::read(dir.join(MODULE_COMPONENT))
            .map_err(|error| anyhow::anyhow!("read '{id}'s component: {error}"))?;
        let actual = sha256_hex(&wasm);
        match read_origin(dir).and_then(|origin| origin.component_sha256) {
            Some(recorded) if recorded == actual => Ok((wasm, actual)),
            Some(_) => anyhow::bail!(
                "'{id}'s component does not match the sha256 recorded when it was installed, so it was not \
                 started; install it again"
            ),
            None => anyhow::bail!(
                "'{id}' has no sha256 recorded for its component, so it was not started; install it again"
            ),
        }
    }

    /// Keeps `id` at the version it is at, or lets updates replace it again.
    pub fn hold(&self, id: &str, held: bool) -> std::io::Result<()> {
        let _alone = self.replacing.write().unwrap_or_else(PoisonError::into_inner);
        let dir = self.installed_dir(id);
        let mut origin = read_origin(&dir).unwrap_or_else(Origin::unknown);
        origin.held = held;
        write_origin_to(&dir, &origin)?;
        self.shipped.forget(id);
        self.shipped(id);
        Ok(())
    }

    pub(crate) fn accept_local_build(&self, id: &str) -> std::io::Result<()> {
        let dir = self.installed_dir(id);
        let wasm = std::fs::read(dir.join(MODULE_COMPONENT))?;
        let mut origin = read_origin(&dir).unwrap_or_else(Origin::unknown);
        origin.component_sha256 = Some(sha256_hex(&wasm));
        write_origin_to(&dir, &origin)
    }
}

/// Records beside the module unpacked in `dir` where it came from.
pub(crate) fn record_origin(dir: &Path, source: Source<'_>) -> std::io::Result<()> {
    let component = dir.join(MODULE_COMPONENT);
    let origin = Origin {
        kind: source.kind.to_string(),
        url: source.url.map(str::to_string),
        installed_at: kroma_primitives::now_secs(),
        bin: stamp_of(&component),
        local_build: false,
        official: source.official,
        registry: source.registry.map(str::to_string),
        component_sha256: std::fs::read(&component).ok().map(|wasm| sha256_hex(&wasm)),
        signer: source.signer.map(str::to_string),
        dev: source.dev,
        held: source.held,
    };
    write_origin_to(dir, &origin)
}

pub(crate) fn read_origin(dir: &Path) -> Option<Origin> {
    let text = std::fs::read_to_string(dir.join(ORIGIN_FILE)).ok()?;
    serde_json::from_str(&text).ok()
}

pub(crate) fn write_origin_to(dir: &Path, origin: &Origin) -> std::io::Result<()> {
    let body = serde_json::to_string(origin).map_err(std::io::Error::other)?;
    std::fs::write(dir.join(ORIGIN_FILE), body)
}
