use kroma::http::Fetch;
use kroma::prelude::*;
use kroma::serde_json::json;

pub struct Dim;

impl Module for Dim {
    fn events(&self) -> Events {
        Events::new()
            .on("viewing.started", dark)
            .on("viewing.resumed", dark)
            .on("viewing.paused", bright)
            .on("viewing.credits", bright)
            .on("viewing.stopped", bright)
    }
}

#[derive(Deserialize)]
struct Settings {
    dark: Option<String>,
    bright: Option<String>,
}

#[derive(Deserialize)]
struct Viewing {
    home: bool,
}

async fn dark(ctx: Ctx, viewing: Viewing) -> Result {
    let settings: Settings = ctx.settings().await?;
    tell_the_lamps(settings.dark, viewing).await
}

async fn bright(ctx: Ctx, viewing: Viewing) -> Result {
    let settings: Settings = ctx.settings().await?;
    tell_the_lamps(settings.bright, viewing).await
}

async fn tell_the_lamps(
    webhook: Option<String>,
    viewing: Viewing,
) -> Result {
    let Some(url) = webhook.filter(|_| viewing.home) else {
        return Ok(());
    };
    kroma::blocking(move || {
        let lamps = Fetch::new().purpose("lamps").max_time(5);
        lamps.post_json(&url, &json!({}))?.ensure_ok()?;
        Ok(())
    })
    .await
}

#[cfg(test)]
mod tests;
