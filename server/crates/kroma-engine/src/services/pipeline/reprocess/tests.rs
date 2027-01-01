mod one_stage;

use super::element::Element;
use super::requeue::Requeue;
use super::{reprocess, requeue_element, stage_for};
use crate::db;
use crate::infra::subtitles::cache_path;
use crate::state::SharedState;
use crate::test_support::{seed_movie, seed_show_episode, test_state};

const FILM_STAGES: [&str; 9] = [
    "pipeline.probe",
    "pipeline.metadata",
    "pipeline.storyboard",
    "pipeline.preview",
    "pipeline.songs",
    "pipeline.faces",
    "pipeline.subtitles",
    "pipeline.credits",
    "pipeline.embed",
];

fn requeue_stage(state: &SharedState, (kind, id): (&str, &str), stage: &str) -> anyhow::Result<()> {
    let element = Element::load(&state.db, kind, id)?;
    Requeue::new(state, &element).stage(stage)
}

fn pending(state: &SharedState, stage: &str) -> i64 {
    db::pipeline::counts(&state.db, stage).unwrap().0
}

fn queued(state: &SharedState, stage: &str) -> Vec<(String, String)> {
    let conn = state.db.get().unwrap();
    let mut rows = conn
        .prepare("SELECT subject_kind, subject_id FROM pipeline_tasks WHERE stage=?1 ORDER BY 2")
        .unwrap();
    let subjects = rows
        .query_map([stage], |row| Ok((row.get(0)?, row.get(1)?)))
        .unwrap();
    subjects.collect::<Result<_, _>>().unwrap()
}

fn subject(kind: &str, id: &str) -> (String, String) {
    (kind.to_string(), id.to_string())
}

fn exec(state: &SharedState, sql: &str) {
    state.db.execute(sql, []).unwrap();
}

fn seed_series(state: &SharedState) {
    seed_show_episode(state, "sh1", "ep1");
    for (id, season, episode) in [("ep2", 1, 2), ("ep3", 2, 1)] {
        exec(
            state,
            &format!(
                "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
                 VALUES ('{id}','episode','E','mkv','lib-shows','sh1',{season},{episode},'t')"
            ),
        );
        exec(
            state,
            &format!("INSERT INTO files (id,item_id,abs_path) VALUES ('{id}-f','{id}','/a/{id}')"),
        );
    }
}

#[test]
fn a_film_goes_through_its_stages_again() {
    let state = test_state();
    seed_movie(&state, "m1");

    let outcome = requeue_element(&state, "item", "m1").unwrap();

    assert_eq!(outcome.subjects, 6);
    assert_eq!(outcome.stages, FILM_STAGES);
    assert_eq!(queued(&state, "probe"), [subject("file", "m1-f")]);
    for stage in ["metadata", "storyboard", "subtitles", "credits", "embed"] {
        assert_eq!(queued(&state, stage), [subject("item", "m1")], "{stage}");
    }
}

#[test]
fn a_home_video_has_no_credits_to_look_for() {
    let state = test_state();
    seed_movie(&state, "v1");
    exec(&state, "UPDATE items SET kind='video' WHERE id='v1'");

    let outcome = requeue_element(&state, "item", "v1").unwrap();

    assert_eq!(outcome.subjects, 5);
    assert_eq!(outcome.stages, FILM_STAGES);
    assert_eq!(pending(&state, "credits"), 0);
}

#[test]
fn an_episode_queues_its_season_and_leaves_the_metadata_to_its_show() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "ep1");

    let outcome = requeue_element(&state, "item", "ep1").unwrap();

    assert_eq!(outcome.subjects, 4);
    assert_eq!(
        outcome.stages,
        [
            "pipeline.probe",
            "pipeline.storyboard",
            "pipeline.preview",
            "pipeline.songs",
            "pipeline.faces",
            "pipeline.subtitles",
            "pipeline.markers"
        ]
    );
    assert_eq!(queued(&state, "markers"), [subject("season", "sh1#1")]);
    assert_eq!(pending(&state, "metadata"), 0);
    assert_eq!(pending(&state, "embed"), 0);
}

#[test]
fn an_episode_with_no_season_of_its_own_queues_no_marker_pass() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "ep1");
    exec(
        &state,
        "UPDATE items SET show_id=NULL, season=NULL WHERE id='ep1'",
    );

    let outcome = requeue_element(&state, "item", "ep1").unwrap();

    assert!(outcome.stages.contains(&"pipeline.markers"));
    assert_eq!(pending(&state, "markers"), 0);
}

#[test]
fn a_show_queues_itself_its_seasons_and_every_episode() {
    let state = test_state();
    seed_series(&state);

    let outcome = requeue_element(&state, "show", "sh1").unwrap();

    assert_eq!(outcome.subjects, 13);
    assert_eq!(
        outcome.stages,
        [
            "pipeline.probe",
            "pipeline.metadata",
            "pipeline.storyboard",
            "pipeline.preview",
            "pipeline.songs",
            "pipeline.faces",
            "pipeline.subtitles",
            "pipeline.markers",
            "pipeline.embed"
        ]
    );
    assert_eq!(queued(&state, "metadata"), [subject("item", "sh1")]);
    assert_eq!(queued(&state, "embed"), [subject("item", "sh1")]);
    assert_eq!(
        queued(&state, "markers"),
        [subject("season", "sh1#1"), subject("season", "sh1#2")]
    );
    assert_eq!(
        queued(&state, "probe"),
        ["ep1-f", "ep2-f", "ep3-f"].map(|id| subject("file", id))
    );
    for stage in ["storyboard", "subtitles"] {
        assert_eq!(
            queued(&state, stage),
            ["ep1", "ep2", "ep3"].map(|id| subject("item", id)),
            "{stage}"
        );
    }
}

#[test]
fn a_reprocess_forgets_what_the_stages_had_made() {
    let state = test_state();
    seed_movie(&state, "m1");
    exec(
        &state,
        r#"UPDATE items SET metadata='{"title":"T"}' WHERE id='m1'"#,
    );
    exec(
        &state,
        r#"UPDATE files SET probed=1, subtitles='[{"codec":"subrip"}]' WHERE item_id='m1'"#,
    );
    db::set_item_vector(&state.db, "m1", &[1.0, 0.0]).unwrap();
    let cached = cache_path(&state.config.data_dir, "/media/m1.mkv", 0);
    std::fs::create_dir_all(cached.parent().unwrap()).unwrap();
    std::fs::write(&cached, "WEBVTT").unwrap();

    requeue_element(&state, "item", "m1").unwrap();

    let item = db::get_item(&state.db, "m1").unwrap().unwrap();
    let probed: i64 = state.db.value("SELECT probed FROM files", []).unwrap();
    assert!(item.metadata.is_none());
    assert_eq!(probed, 0);
    assert_eq!(db::vector_dim(&state.db, "m1").unwrap(), None);
    assert!(!cached.exists());
}

#[test]
fn an_episode_loses_the_embedding_only_its_show_should_have() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "ep1");
    db::set_item_vector(&state.db, "ep1", &[1.0, 0.0]).unwrap();

    requeue_element(&state, "item", "ep1").unwrap();

    assert_eq!(db::vector_dim(&state.db, "ep1").unwrap(), None);
}

#[test]
fn a_reprocessed_element_goes_before_the_backlog() {
    let state = test_state();
    seed_movie(&state, "m1");
    db::pipeline::enqueue(&state.db, "embed", "item", "older", 0, 1).unwrap();

    requeue_stage(&state, ("item", "m1"), "embed").unwrap();

    let first = db::pipeline::claim_batch(&state.db, "embed", 1, 2).unwrap();
    assert_eq!(first[0].0, "m1");
}

#[test]
fn an_element_that_is_gone_or_of_no_known_kind_is_refused() {
    let state = test_state();

    let refusals = [("item", "ghost"), ("show", "ghost"), ("bogus", "x")]
        .map(|(kind, id)| requeue_element(&state, kind, id).map(drop).unwrap_err());

    assert_eq!(
        refusals.map(|error| error.to_string()),
        [
            "unknown item ghost",
            "unknown show ghost",
            r#"unknown element kind "bogus""#
        ]
    );
}

fn drains_kicked_by(state: &SharedState, run: impl FnOnce()) -> Vec<String> {
    let mut events = state.events.subscribe();
    run();
    std::iter::from_fn(|| events.try_recv().ok())
        .map(|event| event.payload_unrouted().to_string())
        .filter(|payload| payload.contains("job.started"))
        .collect()
}

#[tokio::test]
async fn reprocessing_an_element_kicks_the_drain_of_every_stage_it_queued() {
    let state = test_state();
    seed_movie(&state, "m1");

    let kicked = drains_kicked_by(&state, || drop(reprocess(&state, "item", "m1").unwrap()));

    for stage in FILM_STAGES {
        assert!(
            kicked.iter().any(|event| event.contains(stage)),
            "{stage}: {kicked:?}"
        );
    }
}

#[tokio::test]
async fn retrying_one_stage_kicks_its_drain() {
    let state = test_state();
    seed_movie(&state, "m1");

    let kicked = drains_kicked_by(&state, || stage_for(&state, "item", "m1", "embed").unwrap());

    assert!(kicked[0].contains("pipeline.embed"), "{kicked:?}");
}
