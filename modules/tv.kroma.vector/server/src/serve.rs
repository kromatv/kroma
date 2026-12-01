//! The provider side of the embedder: the vector `.kmod`'s answer to the core's
//! `embedder` point, so the core (and any module) can embed text over the port
//! bridge. `embed_batch` is the important one: a catalog-wide reembed sends
//! every document in ONE request, so the module stays fast (per-item calls
//! would be thousands of round-trips).

use std::sync::Arc;

use kroma::points::{embedder, EmbedAsk, EmbedBatchAsk, EmbedderMeta};
use kroma::{blocking, Ctx, Result};

use crate::Embedder;

pub(crate) struct Embedding(pub(crate) Arc<dyn Embedder>);

impl Embedding {
    async fn off_the_runtime<T: Default + Send + 'static>(
        &self,
        work: impl FnOnce(&dyn Embedder) -> T + Send + 'static,
    ) -> T {
        let embedder = Arc::clone(&self.0);
        blocking(move || Ok(work(embedder.as_ref())))
            .await
            .unwrap_or_default()
    }
}

impl embedder::Provider for Embedding {
    async fn embed(&self, _ctx: Ctx, ask: EmbedAsk) -> Result<Vec<f32>> {
        Ok(self.off_the_runtime(move |e| e.embed(&ask.text)).await)
    }

    async fn embed_batch(&self, _ctx: Ctx, ask: EmbedBatchAsk) -> Result<Vec<Vec<f32>>> {
        let texts = ask.texts;
        Ok(self
            .off_the_runtime(move |e| texts.iter().map(|t| e.embed(t)).collect())
            .await)
    }

    async fn meta(&self, _ctx: Ctx) -> Result<EmbedderMeta> {
        Ok(EmbedderMeta {
            dim: u32::try_from(self.0.dim()).unwrap_or_default(),
            relevance_floor: Some(self.0.relevance_floor()),
        })
    }
}

#[cfg(test)]
mod tests {
    use kroma::serde_json::{json, Value};
    use kroma::testing::TestApp;
    use kroma::{Module, Router};

    use super::*;

    // An embedder whose output encodes its input, so a test can tell which
    // text produced which vector - and therefore whether the ORDER survived.
    struct Marking;

    impl Embedder for Marking {
        fn dim(&self) -> usize {
            3
        }
        fn embed(&self, text: &str) -> Vec<f32> {
            vec![
                text.len() as f32,
                text.chars().next().map_or(0.0, |c| c as u32 as f32),
                1.0,
            ]
        }
        fn relevance_floor(&self) -> f32 {
            0.25
        }
    }

    struct Marked;

    impl Module for Marked {
        fn points(&self) -> Router {
            embedder::provide(Embedding(Arc::new(Marking)))
        }
    }

    async fn post(path: &str, body: Value) -> Value {
        TestApp::new(Marked)
            .post(path, body)
            .await
            .expect(200)
            .json()
    }

    #[kroma::test]
    async fn one_text_embeds_to_one_vector() {
        let body = post("/_port/embedder/embed", json!({ "text": "abcd" })).await;

        assert_eq!(body, json!([4.0, 97.0, 1.0]));
    }

    #[kroma::test]
    async fn a_batch_comes_back_in_the_order_it_was_sent() {
        // This is the whole reason `embed_batch` exists: a catalog-wide reembed
        // sends every document in ONE request and zips the answers back onto the
        // ids by POSITION. Reordering here silently attaches every vector to the
        // wrong title.
        let body = post(
            "/_port/embedder/embed_batch",
            json!({ "texts": ["a", "bb", "ccc"] }),
        )
        .await;

        let rows = body.as_array().expect("an array");
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[0][0], 1.0);
        assert_eq!(rows[1][0], 2.0);
        assert_eq!(rows[2][0], 3.0);
    }

    #[kroma::test]
    async fn an_empty_batch_is_an_empty_answer_not_an_error() {
        // The caller filters out titles that need no work, so an empty list is a
        // normal request rather than a bug.
        let body = post("/_port/embedder/embed_batch", json!({ "texts": [] })).await;

        assert_eq!(body, json!([]));
    }

    #[kroma::test]
    async fn the_meta_endpoint_reports_what_the_caller_needs_to_decide_with() {
        // `dim` is what the reembed job compares against to decide whether a
        // stored vector is stale, and the floor is backend-specific - a module
        // that misreported either would leave recommendations quietly wrong.
        let meta = post("/_port/embedder/meta", json!({})).await;

        assert_eq!(meta, json!({ "dim": 3, "relevance_floor": 0.25 }));
    }

    mod conformance;
}
