use axum::body::{to_bytes, Body};
use axum::http::Request;
use kroma_module_host::ServerModule;
use serde::Deserialize;
use tower::ServiceExt;

use super::{adapt, Adapter};
use crate::db::{Migrations, Run, Step};
use crate::prelude::*;
use crate::testing::{ctx, with_state, StubHost};

struct Demo;

struct Bare;

struct Greeting(String);

#[derive(Deserialize)]
struct ItemUpdated {
    id: String,
}

impl Module for Demo {
    fn routes(&self) -> Routes {
        Router::new()
            .route("/language", get(language))
            .route("/greeting", get(greeting))
            .route("/misread", get(misread))
            .into()
    }

    fn reads(&self) -> &'static [&'static str] {
        &["/language"]
    }

    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        Greeting(format!("hello in {}", ctx.metadata_language()))
    }

    fn jobs(&self) -> Jobs {
        Jobs::new()
            .cron("demo.prune", "0 4 * * 0", prune)
            .category("library")
            .manual("demo.scan", |ctx| async move { prune(ctx).await })
    }

    fn events(&self) -> Events {
        Events::new()
            .on("item.updated", seen)
            .on("item.updated", seen)
    }

    async fn on_enable(&self, ctx: Ctx) {
        ctx.publish(crate::host::Event::new(
            "demo.enabled",
            serde_json::json!({}),
        ));
    }
}

impl Module for Bare {}

async fn language(ctx: Ctx) -> String {
    ctx.metadata_language()
}

async fn greeting(ctx: Ctx) -> Result<String> {
    Ok(ctx.state::<Greeting>()?.0.clone())
}

async fn misread(ctx: Ctx) -> Result<String> {
    Ok(ctx.state::<String>()?.to_string())
}

async fn prune(ctx: Ctx) -> Result {
    ctx.publish(crate::host::Event::new(
        "demo.pruned",
        serde_json::json!({}),
    ));
    Ok(())
}

async fn seen(ctx: Ctx, event: ItemUpdated) -> Result {
    ctx.publish(crate::host::Event::new(event.id, serde_json::json!({})));
    Ok(())
}

fn served<M: Module>(adapter: &Adapter<M>) -> &dyn ServerModule<StubHost> {
    adapter
}

fn demo() -> Adapter<Demo> {
    Adapter::new(Demo, "tv.kroma.demo")
}

fn bare() -> Adapter<Bare> {
    Adapter::new(Bare, "tv.kroma.bare")
}

async fn get_from(host: StubHost, path: &str) -> (StatusCode, String) {
    let adapter = demo();
    let routes = served(&adapter)
        .admin_routes(&host)
        .unwrap()
        .with_state(host);
    answer(routes, path).await
}

async fn answer(routes: axum::Router, path: &str) -> (StatusCode, String) {
    let response = routes
        .oneshot(Request::get(path).body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let body = to_bytes(response.into_body(), 1 << 10).await.unwrap();
    (status, String::from_utf8(body.to_vec()).unwrap())
}

#[test]
fn the_runtime_is_told_each_job_with_its_schedule_and_category() {
    let adapter = demo();

    let jobs: Vec<_> = served(&adapter)
        .jobs()
        .into_iter()
        .map(|job| (job.key, job.category, job.schedule))
        .collect();

    assert_eq!(
        jobs,
        [
            ("demo.prune", "maintenance", Some("0 4 * * 0")),
            ("demo.scan", "library", None),
        ]
    );
}

#[tokio::test]
async fn a_job_runs_the_function_the_module_named_for_it() {
    let adapter = demo();
    let host = StubHost::new();
    let job = served(&adapter).jobs().remove(0);

    let ran = served(&adapter).run_job(host.clone(), &job).await.unwrap();

    assert!(ran.is_ok());
    assert_eq!(host.topics(), ["demo.pruned"]);
}

#[tokio::test]
async fn a_job_the_module_does_not_have_fails_by_name() {
    let adapter = demo();
    let mut job = served(&adapter).jobs().remove(0);
    job.key = "demo.missing";

    let ran = served(&adapter)
        .run_job(StubHost::new(), &job)
        .await
        .unwrap();

    assert!(ran.unwrap_err().to_string().contains("demo.missing"));
}

#[tokio::test]
async fn an_event_reaches_every_handler_of_its_topic_read_into_its_type() {
    let adapter = demo();
    let host = StubHost::new();

    served(&adapter)
        .on_event(
            host.clone(),
            "item.updated".into(),
            serde_json::json!({ "type": "item.updated", "id": "movie-1" }),
        )
        .await;

    assert_eq!(served(&adapter).events(), ["item.updated"]);
    assert_eq!(host.topics(), ["movie-1", "movie-1"]);
}

#[tokio::test]
async fn an_event_that_does_not_read_as_its_type_is_dropped() {
    let adapter = demo();
    let host = StubHost::new();

    served(&adapter)
        .on_event(host.clone(), "item.updated".into(), serde_json::json!({}))
        .await;

    assert!(host.topics().is_empty());
}

#[tokio::test]
async fn the_routes_answer_with_the_host_behind_them() {
    let host = StubHost::new().with_metadata_language("fr-FR");

    let answered = get_from(host, "/language").await;

    assert_eq!(answered, (StatusCode::OK, "fr-FR".to_owned()));
}

#[tokio::test]
async fn a_route_reaches_the_state_the_module_built_over_its_host() {
    let host = with_state(&Demo, StubHost::new().with_metadata_language("fr-FR"));

    let answered = get_from(host, "/greeting").await;

    assert_eq!(answered, (StatusCode::OK, "hello in fr-FR".to_owned()));
}

#[tokio::test]
async fn asking_for_state_of_another_type_answers_an_internal_error() {
    let host = with_state(&Demo, StubHost::new());

    let (status, _) = get_from(host, "/misread").await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn enabling_and_disabling_reach_the_module() {
    let adapter = demo();
    let host = StubHost::new();

    served(&adapter).on_enable(host.clone()).await;
    served(&adapter).on_disable(host.clone()).await;

    assert_eq!(host.topics(), ["demo.enabled"]);
}

#[test]
fn the_runtime_is_told_the_reads_a_module_names_and_none_when_it_names_none() {
    let (naming, bare) = (demo(), bare());

    let named = (served(&naming).reads(), served(&bare).reads());

    assert_eq!(named, (["/language"].as_slice(), [].as_slice()));
}

#[test]
fn a_job_run_as_a_plain_function_is_refused_since_the_module_runs_it() {
    let adapter = demo();
    let job = served(&adapter).jobs().remove(0);

    let ran = (job.run)(&StubHost::new());

    assert!(ran.is_err());
}

#[test]
fn the_runtime_knows_a_module_by_the_id_it_was_adapted_with() {
    let adapted = adapt(Bare, "tv.kroma.bare");

    let id = adapted.id();

    assert_eq!(id, "tv.kroma.bare");
}

#[test]
fn a_module_whose_routes_are_written_by_hand_has_no_table_of_them() {
    let adapter = demo();

    let table = served(&adapter).api();

    assert!(table.is_none());
}

#[test]
fn a_module_that_writes_nothing_has_no_job_event_or_migration() {
    let adapter = bare();
    let module = served(&adapter);

    let declared = (
        module.jobs().len(),
        module.events(),
        module.migrations(),
        module.steps().len(),
    );

    assert_eq!(declared, (0, vec![], "", 0));
}

#[tokio::test]
async fn a_module_that_writes_no_route_answers_every_path_with_a_404() {
    let host = with_state(&Bare, StubHost::new());
    let routes = served(&bare())
        .admin_routes(&host)
        .unwrap()
        .with_state(host);

    let (status, _) = answer(routes, "/notes").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_module_that_writes_no_point_answers_every_port_with_a_404() {
    let points = Bare.points().with_state(ctx(StubHost::new()).into());

    let (status, _) = answer(points, "/_port/notes/list").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn enabling_a_module_that_writes_no_hook_publishes_nothing() {
    let adapter = bare();
    let host = StubHost::new();

    served(&adapter).on_enable(host.clone()).await;

    assert!(host.topics().is_empty());
}

#[test]
fn the_schema_a_module_answers_whole_is_the_one_its_database_gets() {
    const STEPS: &[Step] = &[Step {
        name: "0002_notes_pinned",
        run: Run::Sql("ALTER TABLE notes ADD COLUMN pinned INTEGER"),
        rebuilds: false,
    }];

    struct Whole;

    impl Module for Whole {
        fn schema(&self) -> Migrations {
            Migrations {
                baseline: "CREATE TABLE notes (id INTEGER)",
                steps: STEPS,
            }
        }
    }

    let adapted: &dyn ServerModule<StubHost> = &Adapter::new(Whole, "tv.kroma.whole");

    assert_eq!(adapted.migrations(), "CREATE TABLE notes (id INTEGER)");
    assert_eq!(adapted.steps()[0].name, "0002_notes_pinned");
}
