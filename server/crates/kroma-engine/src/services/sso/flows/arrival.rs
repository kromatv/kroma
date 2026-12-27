use tokio::sync::watch;

use super::Flow;

/// A provider's redirect that found its flow.
#[derive(Debug)]
pub struct Arrival {
    pub flow: Flow,
    /// Whether this is the first time the redirect arrives, which is the one
    /// that settles the flow.
    pub is_first: bool,
    pub(super) landing: watch::Receiver<Option<String>>,
}

impl Arrival {
    /// The code the browser carries home, once the flow is settled. `None`
    /// when the flow ended first.
    pub async fn landed(mut self) -> Option<String> {
        let code = self.landing.wait_for(Option::is_some).await.ok()?;
        code.clone()
    }
}
