//! A module's own settings: the values of what its manifest declares under
//! `config`, read from the core over the host callback.

use serde::de::DeserializeOwned;
use serde_json::Value;

#[cfg(test)]
mod tests;

const NOT_FOUND: u16 = 404;

/// Why [`read`] gave no settings.
#[derive(Debug)]
pub enum ConfigError {
    Unreachable(anyhow::Error),
    Refused(u16),
    Mismatch(serde_json::Error),
}

impl std::fmt::Display for ConfigError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let text = match self {
            Self::Unreachable(error) => format!("the core could not be asked: {error:#}"),
            Self::Refused(status) => format!("the core answered {status}"),
            Self::Mismatch(error) => format!("the settings do not fit: {error}"),
        };
        f.write_str(&text)
    }
}

impl std::error::Error for ConfigError {}

/// This module's settings, shaped into `T`: each setting its manifest declares
/// under `config`, by key, holding what the admin saved, else its default.
/// Secrets are included. A setting with neither a value nor a default is absent,
/// so its field is an `Option` or `#[serde(default)]`.
///
/// Asks the core named by `KROMA_CORE_URL`, with `KROMA_MODULE_TOKEN` or else
/// `KROMA_HOST_TOKEN`, as the runtime does: a component's call goes out through
/// `host-api`, which puts the module's own token on it. Blocks the calling thread.
pub fn read<T: DeserializeOwned>() -> Result<T, ConfigError> {
    let core = core_address(|name| std::env::var(name).ok());
    core.and_then(|(core_url, token)| read_from(&core_url, &token))
}

fn core_address(var: impl Fn(&str) -> Option<String>) -> Result<(String, String), ConfigError> {
    let env = |name: &str| {
        var(name).ok_or_else(|| ConfigError::Unreachable(anyhow::anyhow!("{name} is not set")))
    };
    let token = env("KROMA_MODULE_TOKEN").or_else(|_| env("KROMA_HOST_TOKEN"))?;
    Ok((env("KROMA_CORE_URL")?, token))
}

/// [`read`], from the core at `core_url` for the module `module_token` names.
/// A core that predates module settings has none to give, and `T` is then read
/// from an empty object.
pub fn read_from<T: DeserializeOwned>(
    core_url: &str,
    module_token: &str,
) -> Result<T, ConfigError> {
    let url = format!("{}/api/_host/config", core_url.trim_end_matches('/'));
    let answer = kroma_http::Loopback::new()
        .header("authorization", format!("Bearer {module_token}"))
        .get(&url)
        .map_err(ConfigError::Unreachable)?;
    let values = match answer.status {
        200..=299 => answer.json::<Value>().map_err(ConfigError::Unreachable)?,
        NOT_FOUND => Value::Object(serde_json::Map::new()),
        status => return Err(ConfigError::Refused(status)),
    };
    serde_json::from_value(values).map_err(ConfigError::Mismatch)
}
