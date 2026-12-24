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
    tell_the_lamps(ctx, viewing, |settings| settings.dark).await
}

async fn bright(ctx: Ctx, viewing: Viewing) -> Result {
    tell_the_lamps(ctx, viewing, |settings| settings.bright).await
}

async fn tell_the_lamps(
    ctx: Ctx,
    viewing: Viewing,
    webhook: fn(Settings) -> Option<String>,
) -> Result {
    let settings: Settings = ctx.settings().await?;
    let Some(url) = webhook(settings).filter(|_| viewing.home) else {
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
