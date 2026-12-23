use super::*;
use crate::api::test_support::{TestApp, test_app};

fn an_app_reading(root: &std::path::Path) -> TestApp {
    let app = test_app();
    services::settings::set_library_defs(&app.state.settings, &app.state.db, &library(root));
    app
}

fn activity(app: &TestApp) -> services::activity::Activity {
    services::activity::snapshot(&app.state.activity)
}

#[test]
fn a_server_with_an_index_serves_it_and_walks_later() {
    let (pool, s) = settings();
    let root = one_film("plan-deferred");
    walked_at_startup(&pool, &library(root.path()));

    let plan = plan(&pool, &config_reading(root.path()), &s).unwrap();

    assert!(matches!(plan, Plan::Deferred));
}

#[test]
fn demo_films_are_for_a_server_with_nothing_of_its_own_and_an_owner_who_wants_them() {
    let (_pool, s) = settings();
    let bare = kroma_config::Config {
        demo_media: true,
        ..Default::default()
    };
    let refused = kroma_config::Config {
        demo_media: false,
        ..bare.clone()
    };
    let with_films = kroma_config::Config {
        movies_dirs: vec!["/media/films".into()],
        ..bare.clone()
    };

    let wanted = [bare, refused, with_films].map(|config| demo_media_wanted(&config, &s));

    assert_eq!(wanted, [true, false, false]);
}

#[tokio::test]
async fn a_walk_that_ran_before_the_port_opened_is_what_the_console_reports() {
    let root = one_film("applied");
    let app = an_app_reading(root.path());
    let pool = kroma_db::testing::temp_pool("boot-scan");
    let services::scan::Scanned::Applied(data) = walked_at_startup(&pool, &library(root.path()))
    else {
        panic!("the walk found the film");
    };

    Plan::Applied(data).applied(&app.state);

    let told = activity(&app);
    assert_eq!((told.libraries, told.shows, told.items), (1, 0, 1));
    assert!(told.last_scan_at.is_some());
}

#[tokio::test]
async fn a_server_whose_mount_is_away_reports_no_scan() {
    let root = one_film("applied-offline");
    let app = an_app_reading(root.path());

    Plan::Offline.applied(&app.state);

    assert!(activity(&app).last_scan_at.is_none());
}

#[tokio::test]
async fn only_a_deferred_plan_walks_once_the_port_is_open() {
    let root = one_film("deferred-plan");
    let app = an_app_reading(root.path());
    let mut events = app.state.events.subscribe();

    Plan::Deferred.applied(&app.state);
    Plan::Offline.deferred(&app.state);
    let before = events.try_recv().is_err();
    Plan::Deferred.deferred(&app.state);

    assert!(before, "nothing is announced before the port opens");
    let seen = announced_until_the_scan_ends(&mut events).await;
    assert_eq!(seen.first().unwrap()["type"], "scan.started");
    assert_eq!(seen.last().unwrap()["items"], 1);
}
