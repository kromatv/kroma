use kroma::points::{trailer, TrailerFetch, TrailerFetched, TrailerSlice, TrailerVideo};
use kroma::{blocking, Ctx, Error, Result};

use crate::trailers::{Trailers, VideoId};

const DEFAULT_MAX_HEIGHT: u32 = 1080;

/// The `trailer` point as this module answers it: `fetch` a video into the
/// module's folder, `read` the finished MP4 back a slice at a time, and
/// `forget` it once the core holds its own copy.
pub(crate) struct Trailer;

impl trailer::Provider for Trailer {
    async fn fetch(&self, ctx: Ctx, ask: TrailerFetch) -> Result<TrailerFetched> {
        let max_height = ask.max_height.unwrap_or(DEFAULT_MAX_HEIGHT);
        on_trailers(&ctx, move |trailers| {
            trailers.fetch(&VideoId::parse(&ask.video)?, max_height)
        })
        .await
    }

    async fn read(&self, ctx: Ctx, ask: TrailerSlice) -> Result<Vec<u8>> {
        let trailers = ctx.state::<Trailers>()?;
        blocking(move || {
            let video = VideoId::parse(&ask.video).map_err(not_found)?;
            trailers
                .read(&video, ask.offset, ask.length)
                .map_err(not_found)
        })
        .await
    }

    async fn forget(&self, ctx: Ctx, ask: TrailerVideo) -> Result<()> {
        on_trailers(&ctx, move |trailers| {
            trailers.forget(&VideoId::parse(&ask.video)?)
        })
        .await
    }
}

fn not_found(failure: anyhow::Error) -> Error {
    Error::not_found(format!("{failure:#}"))
}

async fn on_trailers<T: Send + 'static>(
    ctx: &Ctx,
    work: impl FnOnce(&Trailers) -> anyhow::Result<T> + Send + 'static,
) -> Result<T> {
    let trailers = ctx.state::<Trailers>()?;
    blocking(move || Ok(work(&trailers)?)).await
}

#[cfg(test)]
mod tests {
    use kroma::serde_json::{json, Value};
    use kroma::testing::TestApp;

    use crate::TrailersModule;

    #[kroma::test]
    async fn a_read_of_a_trailer_never_fetched_is_a_404() {
        let app = TestApp::new(TrailersModule);
        let slice = json!({ "video": "qu5n7RALVpE", "offset": 0, "length": 10 });

        let response = app.post("/_port/trailer/read", slice).await;

        assert_eq!(response.status(), 404);
    }

    #[kroma::test]
    async fn a_fetch_of_a_malformed_id_answers_the_error_envelope() {
        let app = TestApp::new(TrailersModule);

        let answer: Value = app
            .post("/_port/trailer/fetch", json!({ "video": "../x" }))
            .await
            .json();

        assert!(answer["Err"]
            .as_str()
            .unwrap()
            .contains("not a YouTube video id"));
    }

    #[kroma::test]
    async fn forgetting_a_trailer_never_fetched_is_not_an_error() {
        let app = TestApp::new(TrailersModule);

        let answer: Value = app
            .post("/_port/trailer/forget", json!({ "video": "qu5n7RALVpE" }))
            .await
            .json();

        assert_eq!(answer, json!({ "Ok": null }));
    }

    mod conformance;
}
