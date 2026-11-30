use std::sync::Arc;

use kroma::testing::conformance;
use kroma_module_sdk::testing::temp_dir;
use serde_json::json;

use crate::mp4::fixture::{audio_fragments, video_fragments};
use crate::serve::routes;
use crate::test_support::{Recorded, player_answer};
use crate::trailers::Trailers;

fn youtube() -> Arc<Recorded> {
    let video = video_fragments().bytes;
    let audio = audio_fragments().bytes;
    let player = player_answer(video.len(), audio.len(), "189");
    Arc::new(Recorded::serving(
        vec![json!({ "responseContext": { "visitorData": "v1" } }), player],
        vec![(137, video), (140, audio)],
    ))
}

#[tokio::test]
async fn the_routes_answer_the_trailer_contract() {
    let dir = temp_dir("trailers-conformance");
    let trailers = Trailers::with(youtube(), dir.path().to_path_buf(), 64);
    let app: axum::Router = routes(Arc::new(trailers));

    conformance::<kroma::points::trailer::Point>(app).await.assert();
}
