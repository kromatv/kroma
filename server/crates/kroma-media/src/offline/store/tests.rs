use std::path::Path;

use super::super::Video;
use super::super::tests::recipe;
use super::*;

#[test]
fn a_download_two_people_ask_for_at_once_is_begun_once() {
    let dir = kroma_testing::temp_dir("store-begun-once");
    let store = Arc::new(Store::open(dir.path().to_owned()));
    let recipe = recipe(Path::new("film.mkv"), Video::Copy { hevc: false });
    let order = Order { key: "film".to_owned(), recipe };
    lock(&store.jobs).insert(order.key.clone(), Job::Learning);

    let told = store.clone().begin(order, Job::Running { duration_ms: None, pass: None, light: None });

    assert_eq!(told, Readiness::Preparing { progress: None, follow: false });
    assert!(matches!(lock(&store.jobs).get("film"), Some(Job::Learning)));
}
