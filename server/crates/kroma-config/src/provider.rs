use crate::vars::text;

/// The `KROMA_OIDC_*` variables: an OpenID Connect provider's address and this
/// server's registration there.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ProviderEnv {
    pub issuer: String,
    pub client_id: String,
    /// Empty for a public client.
    pub client_secret: String,
    /// What the sign-in button says. Empty leaves the default.
    pub label: String,
}

impl ProviderEnv {
    pub(crate) fn from_env() -> Option<Self> {
        Some(ProviderEnv {
            issuer: text("KROMA_OIDC_ISSUER")?,
            client_id: text("KROMA_OIDC_CLIENT_ID")?,
            client_secret: text("KROMA_OIDC_CLIENT_SECRET").unwrap_or_default(),
            label: text("KROMA_OIDC_LABEL").unwrap_or_default(),
        })
    }
}
