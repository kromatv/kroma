use kroma::host::config;
use kroma::prelude::*;

#[derive(Deserialize)]
#[serde(default)]
pub struct Settings {
    pub minutes: i64,
    pub webhook: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self { minutes: 110, webhook: None }
    }
}

pub async fn read() -> Result<Settings> {
    kroma::blocking(|| Ok(config::read()?)).await
}
