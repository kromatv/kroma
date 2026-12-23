use kroma::http::Fetch;
use kroma::prelude::*;
use kroma::serde_json::json;

pub async fn tell(url: String, title: String) -> Result {
    kroma::blocking(move || {
        Fetch::new()
            .purpose("webhook")
            .post_json(&url, &json!({ "film": title }))?;
        Ok(())
    })
    .await
}
