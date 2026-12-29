use crate::vars::{list, number, switch};

/// The `KROMA_HTTPS*` and `KROMA_TLS_SANS` variables. Each `Option` is `None`
/// to follow the stored setting; a value is over it.
#[derive(Debug, Clone, Default)]
pub struct HttpsEnv {
    pub on: Option<bool>,
    pub port: Option<u16>,
    /// Takes effect once HTTPS runs, and never on the route that hands out the
    /// certificate, so a device can trust it first.
    pub redirect: Option<bool>,
    /// Names the server's own certificate holds on top of the ones it finds.
    pub extra_sans: Vec<String>,
}

impl HttpsEnv {
    pub(crate) fn from_env() -> Self {
        HttpsEnv {
            on: switch("KROMA_HTTPS"),
            port: number("KROMA_HTTPS_PORT"),
            redirect: switch("KROMA_HTTPS_REDIRECT"),
            extra_sans: list("KROMA_TLS_SANS"),
        }
    }
}
