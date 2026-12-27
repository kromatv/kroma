use kroma::db;
use kroma_module_sdk::domain::RequestKind;

use super::*;

const FILM: &str = "films/Alien (1979)/Alien.mkv";

async fn alien_removed() -> House {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    house.core(
        "INSERT INTO monitored (kind,tmdb_id,title,added_at,updated_at) VALUES ('movie',348,'Alien',1,1);
         INSERT INTO wanted (id,kind,tmdb_id,title,status,updated_at) VALUES ('w0','movie',348,'Alien','available',1);",
    );
    house.remove(&[ALIEN]).await;
    house
}

#[kroma::test]
async fn a_film_put_back_is_where_it_was_monitored_again_and_marked_to_keep() {
    let house = alien_removed().await;

    house.put_back(&house.removals().await[0]).await;

    let scans = house.scans();
    let kept: Value = house.app.get("/keeps").await.json();
    let conn = house.catalog.get().unwrap();
    let film = db::get_monitored(&conn, RequestKind::Movie, 348).unwrap();
    let rows = db::wanted_for_title(&conn, RequestKind::Movie, 348).unwrap();
    assert!(house.at(FILM).exists());
    assert_eq!((house.binned(), scans), (vec![], 2));
    assert!(film.is_some());
    assert_eq!(rows[0].status, "available");
    assert_eq!(
        (&kept[0]["kind"], &kept[0]["title"]),
        (&json!("movie"), &json!(ALIEN))
    );
    let removal = &house.removals().await[0];
    assert_eq!(
        (&removal["state"], &removal["leavesAt"]),
        (&json!("back"), &Value::Null)
    );
    assert_eq!(house.proposed().await, [""; 0]);
}

#[kroma::test]
async fn a_film_that_left_the_bin_cannot_come_back() {
    let house = alien_removed().await;
    let removal = house.removals().await[0].clone();
    for day in std::fs::read_dir(house.at("bin")).unwrap() {
        std::fs::remove_dir_all(day.unwrap().path()).unwrap();
    }

    let offered = house.removals().await[0].clone();
    house.put_back(&removal).await;

    assert_eq!(house.scans(), 1);
    let after = &house.removals().await[0];
    assert_eq!(
        (&offered["leavesAt"], &offered["leftIn"]),
        (&Value::Null, &Value::Null)
    );
    assert_eq!(
        (&after["state"], &after["reason"]),
        (&json!("removed"), &json!("gone"))
    );
    assert_eq!(after["settledAt"], removal["settledAt"]);
}

#[kroma::test]
async fn a_film_in_a_bin_that_cannot_be_read_names_it_and_comes_back_once_it_can() {
    let house = alien_removed().await;
    let (bin, unplugged) = (house.at("bin"), house.at("unplugged"));
    std::fs::rename(&bin, &unplugged).unwrap();

    let away = house.removals().await[0].clone();
    house.put_back(&away).await;
    let refused = house.removals().await[0].clone();
    std::fs::rename(&unplugged, &bin).unwrap();
    house.put_back(&refused).await;

    assert_eq!(
        (&away["leavesAt"], &away["leftIn"]),
        (&Value::Null, &json!(bin.to_string_lossy()))
    );
    assert_eq!(
        (&refused["state"], &refused["reason"]),
        (&json!("removed"), &json!("noBin"))
    );
    assert_eq!(house.removals().await[0]["state"], "back");
    assert!(house.at(FILM).exists());
}

#[kroma::test]
async fn a_film_put_back_never_replaces_the_file_that_took_its_place() {
    let house = alien_removed().await;
    std::fs::create_dir_all(house.at("films/Alien (1979)")).unwrap();
    std::fs::write(house.at(FILM), "another").unwrap();

    house.put_back(&house.removals().await[0]).await;

    let after = &house.removals().await[0];
    assert_eq!(
        (&after["state"], &after["reason"]),
        (&json!("removed"), &json!("taken"))
    );
    assert_eq!(std::fs::read_to_string(house.at(FILM)).unwrap(), "another");
    assert_eq!(house.binned(), ["Alien.mkv"]);
}

#[kroma::test]
async fn only_a_removed_title_can_be_put_back() {
    let house = alien_removed().await;
    house.put_back(&house.removals().await[0]).await;

    let twice = house.app.post("/removals/1/back", json!({})).await;
    let unknown = house.app.post("/removals/9/back", json!({})).await;

    twice.expect(404);
    unknown.expect(404);
}

#[kroma::test]
async fn a_removal_the_server_stopped_halfway_is_undone_when_it_starts_again() {
    let house = alien_removed().await;
    let store = house.app.ctx().store();
    store
        .execute("UPDATE removals SET state = 'removing'", ())
        .await
        .unwrap();

    house.work().await;

    let removal = &house.removals().await[0];
    assert_eq!(
        (&removal["state"], &removal["reason"]),
        (&json!("failed"), &json!("notMoved"))
    );
    assert!(house.at(FILM).exists());
    assert_eq!(house.proposed().await, [ALIEN]);
}

#[kroma::test]
async fn a_removal_stopped_halfway_whose_file_is_gone_stays_a_removal() {
    let house = alien_removed().await;
    let store = house.app.ctx().store();
    let halfway = "UPDATE removals SET state = 'removing'";
    store.execute(halfway, ()).await.unwrap();
    std::fs::remove_dir_all(house.at("bin")).unwrap();

    house.work().await;

    let removal = &house.removals().await[0];
    assert_eq!(
        (&removal["state"], &removal["reason"]),
        (&json!("removed"), &json!("notMoved"))
    );
}

#[kroma::test]
async fn a_film_of_two_files_comes_back_whole_or_not_at_all() {
    let house = House::new();
    house.rule("films", 30).await;
    std::fs::create_dir(house.at("films/Extras")).unwrap();
    house.film("heat", "Alien (1979)/Heat.mkv");
    house.file("heat", "films/Extras/Heat.mkv");
    house.watched("ana", "heat", 100);
    house.remove(&["heat"]).await;
    std::fs::write(house.at("films/Extras"), "in the way").unwrap();

    house.put_back(&house.removals().await[0]).await;
    let refused = house.removals().await[0].clone();
    let binned = house.binned();
    std::fs::remove_file(house.at("films/Extras")).unwrap();
    house.put_back(&refused).await;

    assert_eq!(
        (&refused["state"], &refused["reason"]),
        (&json!("removed"), &json!("notMoved"))
    );
    assert_eq!(binned.len(), 2, "{binned:?}");
    assert_eq!(house.removals().await[0]["state"], "back");
    assert!(house.at("films/Extras/Heat.mkv").exists());
}

#[kroma::test]
async fn a_return_the_server_stopped_halfway_goes_on_with_what_is_left() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    house.file(ALIEN, "films/Alien (1979)/Alien 4K.mkv");
    house.remove(&[ALIEN]).await;
    let waiting = std::fs::read_dir(house.at("bin")).unwrap().next().unwrap();
    std::fs::create_dir_all(house.at("films/Alien (1979)")).unwrap();
    std::fs::rename(waiting.unwrap().path().join("Alien.mkv"), house.at(FILM)).unwrap();

    house.put_back(&house.removals().await[0]).await;

    assert_eq!(house.removals().await[0]["state"], "back");
    assert!(house.at("films/Alien (1979)/Alien 4K.mkv").exists());
    assert_eq!(house.binned(), [""; 0]);
}
