use kroma::prelude::*;

#[derive(Deserialize)]
pub struct Settings {
    pub minutes: i64,
    pub webhook: Option<String>,
}
