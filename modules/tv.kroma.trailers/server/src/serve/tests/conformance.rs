use std::sync::Arc;

use kroma::points::trailer;
use kroma::serde_json::json;
use kroma::testing::{conformance, ctx, temp_dir, StubHost};
use kroma::{Host, Module};

use crate::mp4::fixture::{audio_fragments, video_fragments};
use crate::test_support::{player_answer, Recorded};
use crate::trailers::Trailers;
use crate::TrailersModule;

fn youtube() -> Arc<Recorded> {
    let video = video_fragments().bytes;
    let audio = audio_fragments().bytes;
    let player = player_answer(video.len(), audio.len(), "189");
    Arc::new(Recorded::serving(
        vec![
            json!({ "responseContext": { "visitorData": "v1" } }),
            player,
        ],
        vec![(137, video), (140, audio)],
    ))
}

#[kroma::test]
async fn the_module_answers_the_trailer_contract() {
    let dir = temp_dir("trailers-conformance");
    let trailers = Trailers::with(youtube(), dir.path().to_path_buf(), 64);
    let host = StubHost::new().with_service(Arc::new(trailers));
    let app = TrailersModule.points().with_state(Host::from(ctx(host)));

    let report = conformance::<trailer::Point>(app).await;

    report.assert();
}
