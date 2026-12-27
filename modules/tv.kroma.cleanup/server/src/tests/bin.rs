use kroma::host::HostCtx;

use super::*;

const NO_FOLDER: &str = "acqRecycleBin";

#[kroma::test]
async fn with_no_bin_the_list_says_so_and_nothing_can_be_removed() {
    let house = House::with(|host, _| host.with_setting(NO_FOLDER, json!("")));
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);

    house.app.run_job("cleanup.bin").await.unwrap();
    let bin = house.bin().await;
    let listed = house.proposed().await;
    let refused = house
        .app
        .post("/removals", json!({ "items": [ALIEN] }))
        .await;

    assert_eq!(
        (&bin["problem"], &bin["folder"]),
        (&json!("notChosen"), &Value::Null)
    );
    assert_eq!(bin["days"], 30);
    assert_eq!(listed, [ALIEN]);
    refused.expect(409);
    assert!(house.at("films/Alien (1979)/Alien.mkv").exists());
}

#[kroma::test]
async fn a_bin_among_the_films_is_named_with_its_library_and_not_used() {
    let house = House::with(|host, dir| {
        let inside = dir.path().join("films/bin");
        host.with_setting(NO_FOLDER, json!(inside.to_string_lossy()))
    });

    let bin = house.bin().await;
    let refused = house
        .app
        .post("/removals", json!({ "items": [ALIEN] }))
        .await;

    assert_eq!(
        (&bin["problem"], &bin["library"]),
        (&json!("inLibrary"), &json!("Films"))
    );
    refused.expect(409);
}

#[kroma::test]
async fn a_bin_that_is_not_there_is_said_to_be_out_of_reach() {
    let house = House::with(|host, dir| {
        let gone = dir.path().join("unmounted");
        host.with_setting(NO_FOLDER, json!(gone.to_string_lossy()))
            .with_setting("acqRecycleDays", json!(7))
    });

    let bin = house.bin().await;

    assert_eq!(
        (&bin["problem"], &bin["library"]),
        (&json!("unreachable"), &Value::Null)
    );
    assert_eq!(bin["days"], 7);
}

#[cfg(target_family = "wasm")]
#[kroma::test]
async fn a_bin_the_server_has_not_opened_yet_is_said_to_be_on_its_way() {
    let house = House::with(|host, _| host.with_setting(NO_FOLDER, json!("/srv/just-chosen")));

    let bin = house.bin().await;

    assert_eq!(
        (&bin["problem"], &bin["folder"]),
        (&json!("opening"), &json!("/srv/just-chosen"))
    );
}

#[kroma::test]
async fn a_bin_nothing_is_wrong_with_has_no_problem() {
    let house = House::new();

    let bin = house.bin().await;

    assert_eq!(
        bin["folder"],
        house.at("bin").to_string_lossy().into_owned()
    );
    assert_eq!((&bin["days"], &bin["problem"]), (&json!(30), &Value::Null));
}

#[kroma::test]
async fn a_bin_lost_after_the_confirmation_leaves_the_film_where_it_is() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    let confirm = json!({ "items": [ALIEN] });
    house.app.post("/removals", confirm).await.expect(200);
    std::fs::remove_dir(house.at("bin")).unwrap();

    house.work().await;

    let removal = &house.removals().await[0];
    assert_eq!(
        (&removal["state"], &removal["reason"]),
        (&json!("failed"), &json!("noBin"))
    );
    assert!(house.at("films/Alien (1979)/Alien.mkv").exists());
}

#[kroma::test]
async fn the_daily_pass_empties_the_bin_of_what_waited_long_enough() {
    let house = House::new();
    let day = house.at("bin/2026-01-01");
    std::fs::create_dir(&day).unwrap();
    std::fs::write(day.join("Heat.mkv"), "film").unwrap();
    std::fs::OpenOptions::new()
        .write(true)
        .open(day.join("Heat.mkv"))
        .unwrap()
        .set_modified(std::time::UNIX_EPOCH)
        .unwrap();
    std::fs::write(day.join("Alien.mkv"), "film").unwrap();

    house.app.run_job("cleanup.bin").await.unwrap();

    assert_eq!(house.binned(), ["Alien.mkv"]);
    assert_eq!(house.app.host().setting_i64("acqRecycleDays", 30), 30);
}
