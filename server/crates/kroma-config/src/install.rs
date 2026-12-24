use crate::vars::text;

/// How a server got onto the box, as its packaging declares in `KROMA_INSTALL`.
/// A closed set rather than a string, so a `Config` built any way at all still
/// names one of these.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Install {
    #[default]
    Unknown,
    Docker,
    Synology,
    Binary,
}

const DECLARED: [(Install, &str); 3] = [
    (Install::Docker, "docker"),
    (Install::Synology, "synology"),
    (Install::Binary, "binary"),
];

impl Install {
    /// The spelling that goes on the wire and into the packaging's env var.
    pub fn as_str(self) -> &'static str {
        DECLARED
            .iter()
            .find(|(install, _)| *install == self)
            .map_or("unknown", |(_, word)| word)
    }

    pub(crate) fn from_env() -> Self {
        let declared = text("KROMA_INSTALL").unwrap_or_default();
        DECLARED
            .iter()
            .find(|(_, word)| word.eq_ignore_ascii_case(&declared))
            .map_or(Self::Unknown, |(install, _)| *install)
    }
}
