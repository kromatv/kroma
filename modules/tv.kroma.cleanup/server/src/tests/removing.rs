use kroma::db::{self, testing::TempPool};
use kroma::testing::{temp_dir, StubHost};
use kroma_module_sdk::domain::{MinAvailability, MonitoredTitle, RequestKind};
use kroma_module_sdk::requests::monitoring;

use super::*;

async fn alien_watched() -> House {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    house
}

fn monitored(house: &House, title: (RequestKind, u64)) -> Option<MonitoredTitle> {
    let conn = house.catalog.get().unwrap();
    db::get_monitored(&conn, title.0, title.1).unwrap()
}

fn wanted_of_lost(house: &House) -> Vec<(Option<u32>, Option<u32>)> {
    let conn = house.catalog.get().unwrap();
    let rows = db::wanted_for_title(&conn, RequestKind::Show, 4607).unwrap();
    rows.into_iter()
        .map(|row| (row.season, row.episode))
        .collect()
}

/// What monitoring searches for once a file has been gone long enough.
fn missing_after_the_grace(house: &House) -> Vec<String> {
    let core = TempPool::over(house.catalog.clone(), temp_dir("monitoring"));
    let server = StubHost::with_core(core);
    monitoring::reconcile_pass(&server).unwrap();
    house.core("UPDATE wanted SET vanished_at = 0");
    monitoring::reconcile_pass(&server).unwrap();

    let conn = house.catalog.get().unwrap();
    let mut wanted = conn
        .prepare("SELECT id FROM wanted WHERE status = 'wanted'")
        .unwrap();
    let ids = wanted.query_map([], |row| row.get(0)).unwrap();
    ids.map(Result::unwrap).collect()
}

const MONITORED: &str = "
    INSERT INTO monitored (kind,tmdb_id,title,seasons,min_availability,added_at,updated_at) VALUES
        ('movie',348,'Alien','[]','announced',1,1), ('show',4607,'Lost','[1,2]','released',1,1);
    INSERT INTO wanted (id,kind,tmdb_id,title,season,episode,status,updated_at) VALUES
        ('w0','movie',348,'Alien',NULL,NULL,'available',1),
        ('w1','episode',4607,'Lost',1,1,'available',1),
        ('w2','episode',4607,'Lost',1,2,'available',1),
        ('w3','episode',4607,'Lost',2,1,'available',1);";

#[kroma::test]
async fn a_confirmed_film_goes_to_the_bin_with_its_subtitles_and_every_edition() {
    let house = alien_watched().await;
    house.file(ALIEN, "films/Alien (1979)/Alien 4K.mkv");
    std::fs::write(house.at("films/Alien (1979)/Alien.fr.srt"), "sous-titres").unwrap();

    house.remove(&[ALIEN]).await;

    assert_eq!(
        house.binned(),
        ["Alien 4K.mkv", "Alien.fr.srt", "Alien.mkv"]
    );
    assert!(!house.at("films/Alien (1979)").exists());
    assert!(house.at("films").exists());
    assert_eq!(
        house.app.host().jobs(),
        [("cleanup.work", "cleanup"), ("library.scan", "cleanup")]
    );
}

#[kroma::test]
async fn a_folder_that_still_holds_something_stays() {
    let house = alien_watched().await;
    std::fs::write(house.at("films/Alien (1979)/poster.jpg"), "picture").unwrap();

    house.remove(&[ALIEN]).await;

    assert!(house.at("films/Alien (1979)/poster.jpg").exists());
}

#[kroma::test]
async fn a_removal_is_recorded_with_who_confirmed_it_and_until_when_it_can_go_back() {
    let house = alien_watched().await;

    house.remove(&[ALIEN]).await;

    let removal = &house.removals().await[0];
    assert_eq!(removal["title"]["item"], ALIEN);
    assert_eq!(
        (&removal["state"], &removal["reason"]),
        (&json!("removed"), &Value::Null)
    );
    assert_eq!(
        (&removal["days"], &removal["size"]),
        (&json!(30), &json!(10))
    );
    assert_eq!(removal["confirmedBy"], "ana");
    let thirty_days = 30 * 24 * 60 * 60 * 1000;
    let settled = removal["settledAt"].as_i64().unwrap();
    assert_eq!(removal["leavesAt"].as_i64().unwrap(), settled + thirty_days);
}

#[kroma::test]
async fn a_film_on_its_way_is_not_proposed_nor_removed_twice() {
    let house = alien_watched().await;
    let confirm = json!({ "items": [ALIEN] });

    let once = house
        .app
        .post("/removals", confirm.clone())
        .await
        .expect(200)
        .json();
    let twice = house
        .app
        .post("/removals", confirm)
        .await
        .expect(200)
        .json();
    let meanwhile = house.proposed().await;
    house.work().await;

    assert_eq!((once, twice), (json!([1]), json!([])));
    assert_eq!(meanwhile, [""; 0]);
    assert_eq!(house.removals().await.as_array().unwrap().len(), 1);
}

#[kroma::test]
async fn a_film_somebody_started_after_the_confirmation_stays() {
    let house = alien_watched().await;
    let confirm = json!({ "items": [ALIEN] });
    house.app.post("/removals", confirm).await.expect(200);
    house.stopped("ben", ALIEN, (30, 0));

    house.work().await;

    assert_eq!(house.removals().await[0]["state"], "stayed");
    assert!(house.at("films/Alien (1979)/Alien.mkv").exists());
    assert_eq!(house.app.host().jobs(), [("cleanup.work", "cleanup")]);
}

#[kroma::test]
async fn a_film_with_no_rule_any_more_or_marked_to_keep_stays() {
    let house = alien_watched().await;
    house.rule("shows", 30).await;
    house.watched("ana", PILOT, 100);
    let confirm = json!({ "items": [ALIEN, PILOT] });
    house.app.post("/removals", confirm).await.expect(200);
    house.app.delete("/rules/films").await.expect(204);
    let show = json!({ "kind": "show", "id": "lost" });
    house.app.post("/keeps", show).await.expect(204);

    house.work().await;

    let removals = house.removals().await;
    assert_eq!(
        (&removals[0]["state"], &removals[1]["state"]),
        (&json!("stayed"), &json!("stayed"))
    );
    assert_eq!(house.binned(), [""; 0]);
}

#[kroma::test]
async fn a_removed_film_is_not_searched_for_again() {
    let house = alien_watched().await;
    house.core(MONITORED);

    house.remove(&[ALIEN]).await;

    assert_eq!(monitored(&house, (RequestKind::Movie, 348)), None);
}

#[kroma::test]
async fn monitoring_searches_for_a_file_deleted_by_hand_and_for_none_that_was_removed() {
    let house = alien_watched().await;
    house.rule("shows", 30).await;
    house.watched("ana", PILOT, 100);
    house.core(MONITORED);

    house.remove(&[ALIEN, PILOT]).await;
    house.core("UPDATE items SET absent_since = 1 WHERE id IN ('alien','lost-1-1','lost-1-2')");
    let missing = missing_after_the_grace(&house);

    assert_eq!(missing, ["w2"]);
}

#[kroma::test]
async fn a_removed_episode_leaves_the_rest_of_its_show_monitored() {
    let house = House::new();
    house.rule("shows", 30).await;
    house.watched("ana", PILOT, 100);
    house.core(MONITORED);

    house.remove(&[PILOT]).await;

    assert_eq!(
        wanted_of_lost(&house),
        [(Some(1), Some(2)), (Some(2), Some(1))]
    );
    let lost = monitored(&house, (RequestKind::Show, 4607)).unwrap();
    assert_eq!(lost.seasons, [1, 2]);
}

#[kroma::test]
async fn a_file_of_two_episodes_stops_both_being_wanted() {
    let house = House::new();
    house.rule("shows", 30).await;
    house.core("DELETE FROM items WHERE show_id = 'lost'");
    house.episode("double", (1, 1, Some(2)));
    house.watched("ana", "double", 100);
    house.core(MONITORED);

    house.remove(&["double"]).await;

    assert_eq!(wanted_of_lost(&house), [(Some(2), Some(1))]);
}

#[kroma::test]
async fn a_film_that_cannot_be_moved_stays_monitored_with_every_file_in_place() {
    let house = alien_watched().await;
    house.core(MONITORED);
    house.file(ALIEN, "films/Alien (1979)/Zebra.mkv");
    std::fs::remove_file(house.at("films/Alien (1979)/Zebra.mkv")).unwrap();

    house.remove(&[ALIEN]).await;

    let removal = &house.removals().await[0];
    assert_eq!(
        (&removal["state"], &removal["reason"]),
        (&json!("failed"), &json!("notMoved"))
    );
    assert!(house.at("films/Alien (1979)/Alien.mkv").exists());
    let film = monitored(&house, (RequestKind::Movie, 348)).unwrap();
    assert_eq!(film.min_availability, MinAvailability::Announced);
}
